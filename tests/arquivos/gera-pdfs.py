"""Gera os PDFs de teste do Atualizar com arquivos. Tudo é INVENTADO: nenhum banco, nome ou número real.

- extrato-inventado.pdf: sem senha, com texto em colunas.
- com-senha.pdf: o mesmo texto, protegido pela senha inventada 1234 (proteção padrão do PDF, RC4 de 40 bits).
- sem-texto.pdf: uma página só com um desenho, como um PDF escaneado.
- conta-de-luz.pdf: conta de luz no formato da Enel, com débito automático no Santander (senha 1234).
- conta-de-luz-sem-debito.pdf: a conta do mês seguinte, sem débito automático e sem senha.

Rodar: python3 tests/arquivos/gera-pdfs.py
"""
import hashlib
import os

PASTA = os.path.dirname(os.path.abspath(__file__))
PAD = bytes.fromhex("28BF4E5E4E758A4164004E56FFFA01082E2E00B6D0683E802F0CA9FE6453697A")
ID = hashlib.md5(b"pepita-teste").digest()

LINHAS = [
    (50, 780, "Banco Inventado S.A."),
    (50, 760, "Extrato de conta corrente"),
    (50, 740, "Cliente: Pessoa de Teste   CPF 000.000.000-00"),
    (50, 700, "Data"), (130, 700, "Descricao"), (420, 700, "Valor"),
    (50, 680, "05/12/2026"), (130, 680, "PADARIA EXEMPLO"), (420, 680, "-23,40"),
    (50, 660, "08/12/2026"), (130, 660, "LOJA DE TESTE"), (420, 660, "-89,90"),
    (50, 620, "Saldo em 08/12/2026"), (420, 620, "1.234,56"),
]


# Conta de luz no formato da Enel São Paulo, com débito automático no Santander. Valores e nome inventados.
LUZ = [
    (50, 800, "ENEL DISTRIBUICAO SAO PAULO"),
    (50, 780, "Pessoa de Teste"),
    (50, 760, "Debito Automatico BANCO SANTANDER S.A"),
    (50, 740, "Sua conta nao esta em debito automatico? Cadastre-se em seu banco"),
    (20, 700, "DATA DE EMISSAO:"), (140, 700, "NOTA FISCAL:"), (230, 700, "REFERENCIA:"),
    (320, 700, "DATA DE VENCIMENTO:"), (470, 700, "VALOR DO DOCUMENTO:"),
    (20, 685, "25/11/2026"), (140, 685, "123456789"), (230, 685, "11/2026"),
    (320, 685, "15/12/2026"), (470, 685, "R$ 187,43"),
]
# A mesma conta sem débito automático, do mês seguinte.
LUZ_SEM_DEBITO = [l for l in LUZ if not l[2].startswith("Debito")]
LUZ_SEM_DEBITO = [(x, y, {"11/2026": "12/2026", "15/12/2026": "14/01/2027", "R$ 187,43": "R$ 201,10"}.get(t, t)) for x, y, t in LUZ_SEM_DEBITO]


def rc4(chave, dados):
    s = list(range(256))
    j = 0
    for i in range(256):
        j = (j + s[i] + chave[i % len(chave)]) % 256
        s[i], s[j] = s[j], s[i]
    i = j = 0
    saida = bytearray()
    for b in dados:
        i = (i + 1) % 256
        j = (j + s[i]) % 256
        s[i], s[j] = s[j], s[i]
        saida.append(b ^ s[(s[i] + s[j]) % 256])
    return bytes(saida)


def preenche(senha):
    return (senha.encode("latin-1") + PAD)[:32]


def conteudo(linhas):
    partes = []
    for x, y, t in linhas:
        t = t.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        partes.append(f"BT /F1 11 Tf {x} {y} Td ({t}) Tj ET")
    return "\n".join(partes).encode("latin-1")


def monta(nome, corpo, senha=None):
    P = -4
    chave = None
    extra_trailer = ""
    objetos = {}
    if senha is not None:
        dono = rc4(hashlib.md5(preenche(senha)).digest()[:5], preenche(senha))
        chave = hashlib.md5(preenche(senha) + dono + P.to_bytes(4, "little", signed=True) + ID).digest()[:5]
        usuario = rc4(chave, PAD)
        objetos[6] = f"<< /Filter /Standard /V 1 /R 2 /O <{dono.hex()}> /U <{usuario.hex()}> /P {P} >>".encode()
        extra_trailer = " /Encrypt 6 0 R"

    def cifra(num, dados):
        if chave is None:
            return dados
        k = hashlib.md5(chave + num.to_bytes(3, "little") + (0).to_bytes(2, "little")).digest()[:10]
        return rc4(k, dados)

    stream = cifra(4, corpo)
    objetos[1] = b"<< /Type /Catalog /Pages 2 0 R >>"
    objetos[2] = b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>"
    objetos[3] = b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>"
    objetos[4] = b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream"
    objetos[5] = b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
    saida = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    posicoes = {}
    for num in sorted(objetos):
        posicoes[num] = len(saida)
        saida += f"{num} 0 obj\n".encode() + objetos[num] + b"\nendobj\n"
    xref = len(saida)
    total = max(objetos) + 1
    saida += f"xref\n0 {total}\n0000000000 65535 f \n".encode()
    for num in range(1, total):
        saida += f"{posicoes[num]:010d} 00000 n \n".encode()
    saida += f"trailer\n<< /Size {total} /Root 1 0 R /ID [<{ID.hex()}> <{ID.hex()}>]{extra_trailer} >>\nstartxref\n{xref}\n%%EOF\n".encode()
    with open(os.path.join(PASTA, nome), "wb") as f:
        f.write(saida)


if __name__ == "__main__":
    monta("extrato-inventado.pdf", conteudo(LINHAS))
    monta("com-senha.pdf", conteudo(LINHAS), senha="1234")
    monta("sem-texto.pdf", b"0.9 0.4 0.5 rg 100 500 200 200 re f")
    monta("conta-de-luz.pdf", conteudo(LUZ), senha="1234")
    monta("conta-de-luz-sem-debito.pdf", conteudo(LUZ_SEM_DEBITO))
    print("PDFs de teste gerados em", PASTA)
