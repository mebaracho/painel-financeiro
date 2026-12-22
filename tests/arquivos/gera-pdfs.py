"""Gera os PDFs de teste do Atualizar com arquivos. Tudo é INVENTADO: nenhum banco, nome ou número real.

- extrato-inventado.pdf: sem senha, com texto em colunas.
- com-senha.pdf: o mesmo texto, protegido pela senha inventada 1234 (proteção padrão do PDF, RC4 de 40 bits).
- sem-texto.pdf: uma página só com um desenho, como um PDF escaneado.
- conta-de-luz.pdf: conta de luz no formato da Enel, com débito automático no Santander (senha 1234).
- conta-de-luz-sem-debito.pdf: a conta do mês seguinte, sem débito automático e sem senha.
- extrato-santander.pdf: extrato da conta no formato do Santander, em 2 páginas (senha 1234).
- extrato-santander-soma-errada.pdf: o mesmo, com o total de débitos errado (para o aviso de soma).
- fatura-santander.pdf: fatura do cartão no formato do Santander, com as compras em duas colunas.
- fatura-inter.pdf: fatura do cartão no formato do Inter, com dois cartões, juros e a próxima fatura (senha 1234).
- conta-de-gas.pdf: conta de gás no formato da Comgás, em débito automático sem dizer o banco.
- conta-de-internet.pdf: conta de internet no formato da Claro, em boleto, com multa e juros.
- extrato-inter.csv: extrato da conta no CSV do Inter, na codificação do Windows.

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


# Extrato do Santander ("Extrato Consolidado Inteligente"). Colunas: data, descrição, documento, movimento, saldo.
def mov(y, data, desc, doc, valor, saldo=None):
    linha = ([(40, y, data)] if data else []) + [(80, y, desc), (330, y, doc), (420, y, valor)]
    return linha + ([(500, y, saldo)] if saldo else [])


EXTRATO_P1 = [
    (40, 800, "EXTRATO CONSOLIDADO INTELIGENTE"), (40, 785, "novembro/2026"),
    (40, 760, "Acesse: santander.com.br/atendimento-santander"),
    (40, 740, "Resumo - novembro/2026"), (40, 725, "Nome"), (40, 710, "ANA EXEMPLO DE TESTE"),
    (40, 690, "(+)"), (80, 690, "Total de Créditos"), (420, 690, "3.150,00"),
    (40, 675, "(-)"), (80, 675, "Total de Débitos"), (420, 675, "2.774,73"),
    (40, 650, "Conta Corrente"), (40, 635, "Movimentação"),
    (40, 620, "Data"), (80, 620, "Descrição"), (330, 620, "Nº Documento"), (420, 620, "Movimento (R$)"), (500, 620, "Saldo (R$)"),
    (80, 605, "SALDO EM 31/10"), (500, 605, "120,00-"),
    *mov(590, "03/11", "CREDITO DE SALARIO", "000123", "3.000,00"),
    (80, 575, "CNPJ 000000000000000"),
    *mov(560, None, "PIX ENVIADO", "-", "450,00-"),
    (80, 545, "Loja Inventada Ltda"),
    *mov(530, None, "PAGAMENTO CARTAO CREDITO BCE", "000456", "1.800,00-"),
    (80, 515, "03/11 10:15 CARTAO VISA"),
    *mov(500, None, "JUROS SALDO UTILIZ ATE LIMITE", "-", "12,40-"),
    (80, 485, "PERIODO: 01/10 A 31/10/26"),
    *mov(470, None, "IOF ADICIONAL - AUTOMATICO", "-", "1,50-", "616,10"),
    (40, 100, "Extrato_PF_A4_Inteligente - 01/12/2026"), (40, 85, "BALP_XX_TESTE.PIM -"), (40, 70, "Pagina: 1/2"),
]
EXTRATO_P2 = [
    (40, 800, "EXTRATO CONSOLIDADO INTELIGENTE"), (40, 785, "novembro/2026"),
    (40, 770, "Data"), (80, 770, "Descrição"), (330, 770, "Nº Documento"), (420, 770, "Movimento (R$)"), (500, 770, "Saldo (R$)"),
    *mov(755, "10/11", "DEBITO AUT. CTA ENERGIA ELETRICA", "-", "187,43-"),
    (80, 740, "ENEL ENERGIA"),
    *mov(725, None, "PIX RECEBIDO", "-", "150,00"),
    (80, 710, "ANA EXEMPLO DE TESTE"),
    *mov(695, None, "PIX ENVIADO", "-", "300,00-", "278,67"),
    (80, 680, "Ana Exemplo De Teste"),
    *mov(665, "12/11", "PIX ENVIADO PADARIA EXEMPLO", "-", "23,40-", "255,27"),
    (80, 650, "SALDO EM 30/11"), (500, 650, "255,27"),
    (40, 620, "Saldos por Período"),
    (40, 590, "Débito Automático em Conta Corrente"),
    (40, 575, "10/11"), (80, 575, "ENEL"), (330, 575, "123"), (420, 575, "187,43"), (500, 575, "Sim"),
    (40, 100, "Extrato_PF_A4_Inteligente - 01/12/2026"), (40, 85, "BALP_XX_TESTE.PIM -"), (40, 70, "Pagina: 2/2"),
]
EXTRATO_ERRADO_P1 = [(x, y, "2.700,00" if t == "2.774,73" else t) for x, y, t in EXTRATO_P1]


# Fatura do cartão do Santander. As compras vêm em duas colunas; à esquerda, um símbolo antes de algumas.
def compra(y, x, data_desc, valor, parcela=None, simbolo=None):
    itens = [(x - 15, y, simbolo)] if simbolo else []
    itens.append((x, y, data_desc))
    if parcela:
        itens.append((x + 160, y, parcela))
    return itens + [(x + 210, y, valor)]


FATURA_P1 = [
    (40, 800, "ANA EXEMPLO DE TESTE - XXXX XXXX XXXX 0000"),
    (40, 785, "Olá, Ana! Esta é a fatura do seu cartão FREE VISA"),
    (40, 760, "Total a Pagar"), (200, 760, "Vencimento"), (330, 760, "Seu limite é"),
    (40, 745, "R$ 539,70"), (200, 745, "05/12/2026"), (330, 745, "R$5.000,00"),
    (40, 700, "Histórico de Faturas"), (200, 700, "NOV."), (260, 700, "R$ 1.100,00"), (360, 700, "01/10/26 a 29/10/26"),
    (40, 680, "Consulte seus gastos em tempo real no App Santander."),
]
FATURA_P2 = [
    (40, 800, "Detalhamento da Fatura"),
    (40, 785, "ANA TESTE - XXXX XXXX XXXX 0000"), *compra(785, 325, "28/11 UBER *TRIP", "23,90", simbolo="1"),
    (40, 770, "Pagamento e Demais Créditos"), *compra(770, 325, "29/11 PADARIA EXEMPLO", "15,00", simbolo="1"),
    (40, 755, "Compra Data Descrição"), (150, 755, "Parcela"), (200, 755, "R$"), (240, 755, "US$"),
    *compra(740, 40, "02/11 PAGAMENTO DE FATURA-INTERNET", "-1.100,00"),
    *compra(725, 40, "03/11 LOJA INVENTADA", "-59,90"),
    (40, 710, "Parcelamentos"),
    *compra(695, 40, "15/07 LOJA DE MOVEIS TESTE", "120,00", parcela="05/10"), *compra(695, 325, "30/10 LIVRARIA EXEMPLO", "89,90"),
    *compra(680, 40, "20/02 CURSO EXEMPLO", "80,00", parcela="10/10"),
    (40, 665, "Despesas"), *compra(665, 325, "02/11 FARMACIA TESTE", "42,35"),
    *compra(650, 40, "31/10 CAFE INVENTADO", "18,00", simbolo="1"), *compra(650, 325, "05/11 MERCADO EXEMPLO", "210,45", simbolo="1"),
    (40, 620, "VALOR TOTAL"), (250, 620, "599,60"), (300, 620, "0,00"),
    (40, 590, "Resumo da Fatura"),
    (40, 575, "Saldo Anterior"), (330, 575, "1.100,00"),
    (40, 560, "(+) Total Despesas/Débitos no Brasil"), (330, 560, "599,60"),
    (40, 545, "(+) Total Despesas/Débitos no Exterior"), (330, 545, "0,00"),
    (40, 530, "(-) Total de pagamentos"), (330, 530, "1.100,00"),
    (40, 515, "(-) Total de créditos"), (330, 515, "59,90"),
    (40, 500, "(=) Saldo Desta Fatura"), (330, 500, "539,70"),
]

# Fatura do cartão do Inter. Cada compra: data por extenso, descrição, beneficiário ("-" quando não há) e valor;
# pagamento com "+". Dois cartões (o físico e o virtual), juros sem linha própria e a próxima fatura no fim.
def item_inter(y, data, desc, valor, benef="-"):
    return [(40, y, data), (130, y, desc), (330, y, benef), (460, y, valor)]


CABECALHO_INTER = [(40, 815, "ANA EXEMPLO DE TESTE"), (40, 800, "0000****0000"), (200, 800, "25/12/2026"), (350, 800, "R$ 612,40")]
COLUNAS_INTER = [(40, 0, "Data"), (130, 0, "Movimentação"), (330, 0, "Beneficiário"), (460, 0, "Valor")]


def colunas_inter(y):
    return [(x, y, t) for x, _, t in COLUNAS_INTER]


FATURA_INTER_P1 = [
    (40, 800, "Resumo da fatura"),
    (40, 785, "Olá, Ana ! A sua fatura chegou!"),
    (40, 760, "Limite de crédito total"), (40, 745, "Total da sua fatura"),
    (300, 760, "R$ 5.000,00"), (300, 745, "R$ 612,40"),
    (40, 720, "Data de Vencimento"),
    (40, 705, "Este é o valor que você precisa pagar nesse mês"), (400, 705, "25/12/2026"),
    (40, 690, "Pagamento mínimo: R$ 91,86"),
]
FATURA_INTER_P2 = CABECALHO_INTER + [
    (40, 770, "DESPESAS DO MÊS"), (200, 770, "VALOR ANTECIPADO"), (350, 770, "FATURA ATUAL"),
    (40, 755, "R$ 600,00"), (200, 755, "R$ 0,00"), (350, 755, "R$ 612,40"),
    (40, 730, "Descritivo detalhado"),
    (40, 715, "Despesas do mês"), (350, 715, "R$ 600,00"),
    (40, 700, "Valor total de juros e encargos"), (350, 700, "R$ 12,40"),
    (40, 685, "Valor antecipado"), (350, 685, "R$ 0,00"),
]
FATURA_INTER_P3 = [(40, 830, "Fatura atual"), (350, 830, "R$ 612,40")] + CABECALHO_INTER + [
    (40, 770, "Despesas da fatura"),
    (40, 755, "CARTÃO 0000****0000"), *colunas_inter(740),
    *item_inter(725, "20 de nov. 2026", "PAGAMENTO ON LINE", "+ R$ 1.050,00"),
    (40, 710, "Total CARTÃO 0000****0000"), (460, 710, "R$ 0,00"),
    (40, 690, "CARTÃO 0000****1111"), *colunas_inter(675),
    *item_inter(660, "15 de jul. 2026", "LOJA DE MOVEIS (Parcela 06 de 10)", "R$ 120,00"),
    *item_inter(645, "21 de nov. 2026", "PADARIA EXEMPLO", "R$ 23,50"),
    *item_inter(630, "03 de dez. 2026", "LIVRARIA INVENTADA", "R$ 89,90"),
    *item_inter(615, "10 de dez. 2026", "PIX NO CREDITO", "R$ 150,00", benef="PESSOA INVENTADA"),
]
FATURA_INTER_P4 = CABECALHO_INTER + [
    (40, 770, "Despesas da fatura"),
    (40, 755, "CARTÃO 0000****1111"), *colunas_inter(740),
    *item_inter(725, "14 de dez. 2026", "MERCADO EXEMPLO", "R$ 216,60"),
    (40, 710, "Total CARTÃO 0000****1111"), (460, 710, "R$ 600,00"),
    (40, 680, "Próxima fatura"),
    (40, 665, "Data de corte: 18/01/2027"),
    (40, 650, "LOJA DE MOVEIS (Parcela 07 de 10)"), (330, 650, "R$ 120,00"),
    (40, 620, "Fale com a gente pelo chat, no nosso Super App,"),
    (40, 605, "ou acesse: www.bancointer.com.br"),
]

# Conta de gás da Comgás: débito automático, sem dizer o banco.
GAS = [
    (40, 800, "Companhia de Gás de São Paulo"), (300, 800, "ANA EXEMPLO DE TESTE"), (40, 785, "COMGAS"),
    (40, 760, "Tipo da instalação: Cativo"), (200, 760, "Data da leitura anterior: 01.11.2026"), (420, 760, "Vencimento"), (500, 760, "Valor total"),
    (40, 745, "Segmento: Residencial"), (200, 745, "Data da leitura atual: 01.12.2026"),
    (420, 730, "18.12.2026"), (500, 730, "R$48,20"),
    (300, 715, "Mês Ref. nov/2026"),
    (40, 690, "Débito automático conta de gás 10/2026 liquidada"),
    (40, 660, "Para cadastramento em Débito Automático:"), (250, 660, "Mês de Referência"), (360, 660, "Vencimento"), (440, 660, "Valor Total a Pagar"),
    (40, 645, "Banco Ag. Código usuário: 000000000000"), (250, 645, "nov/2026"), (360, 645, "18.12.2026"), (440, 645, "R$48,20"),
    (40, 600, "DÉBITO"), (40, 585, "AUTOMÁTICO"),
]

# Conta de internet da Claro: boleto, com multa e juros de uma conta paga atrasada.
INTERNET = [
    (40, 800, "ANA EXEMPLO DE TESTE"), (250, 800, "Código"), (350, 800, "Vencimento"), (450, 800, "Valor"),
    (40, 785, "CPF/CNPJ"), (250, 785, "Forma de Pagamento"),
    (250, 770, "BOLETO BANCÁRIO"),
    (40, 750, "Acesse claro.com.br/minha-claro, faça seu login"),
    (40, 730, "Internet"), (450, 730, "99,90"),
    (40, 715, "Total Cobranças Adicionais"), (450, 715, "4,30"),
    (40, 690, "Cliente"), (150, 690, "Identificação para Débito"), (300, 690, "Mês Referência"), (380, 690, "Vencimento"), (470, 690, "Valor"),
    (40, 675, "ANA EXEMPLO DE TESTE"), (150, 675, "NET SERVICOS 0000000000000"), (300, 675, "Novembro/2026 20/12/2026"), (470, 675, "104,20"),
]

INTER_CSV = """Extrato Conta Corrente 
Conta ;00000000
Período ;01/11/2026 a 30/11/2026
Saldo ;0,00

Data Lançamento;Histórico;Descrição;Valor;Saldo
03/11/2026;Pix recebido;Pessoa Inventada;500,00;500,00
05/11/2026;Pix enviado ;Clinica Exemplo Ltda;-180,00;320,00
06/11/2026;Pix enviado ;Ana Exemplo De Teste;-100,00;220,00
20/11/2026;Pagamento efetuado;Pagamento Fatura - ANA EXEMPLO DE TESTE;-1.250,00;-1.030,00
"""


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
    return "\n".join(partes).encode("cp1252")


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

    # Uma página por corpo. Os objetos 1 a 6 são fixos; as páginas extras vêm depois (7 em diante).
    corpos = corpo if isinstance(corpo, list) else [corpo]
    paginas = []
    for i, c in enumerate(corpos):
        pag, cont = (3, 4) if i == 0 else (7 + 2 * (i - 1), 8 + 2 * (i - 1))
        stream = cifra(cont, c)
        objetos[pag] = f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents {cont} 0 R >>".encode()
        objetos[cont] = b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream"
        paginas.append(pag)
    objetos[1] = b"<< /Type /Catalog /Pages 2 0 R >>"
    objetos[2] = f"<< /Type /Pages /Kids [{' '.join(f'{p} 0 R' for p in paginas)}] /Count {len(paginas)} >>".encode()
    objetos[5] = b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"
    saida = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    posicoes = {}
    for num in sorted(objetos):
        posicoes[num] = len(saida)
        saida += f"{num} 0 obj\n".encode() + objetos[num] + b"\nendobj\n"
    xref = len(saida)
    total = max(objetos) + 1
    saida += f"xref\n0 {total}\n0000000000 65535 f \n".encode()
    for num in range(1, total):
        # Sem senha não há o objeto 6: ele entra na tabela como livre.
        saida += (f"{posicoes[num]:010d} 00000 n \n" if num in posicoes else "0000000000 65535 f \n").encode()
    saida += f"trailer\n<< /Size {total} /Root 1 0 R /ID [<{ID.hex()}> <{ID.hex()}>]{extra_trailer} >>\nstartxref\n{xref}\n%%EOF\n".encode()
    with open(os.path.join(PASTA, nome), "wb") as f:
        f.write(saida)


if __name__ == "__main__":
    monta("extrato-inventado.pdf", conteudo(LINHAS))
    monta("com-senha.pdf", conteudo(LINHAS), senha="1234")
    monta("sem-texto.pdf", b"0.9 0.4 0.5 rg 100 500 200 200 re f")
    monta("conta-de-luz.pdf", conteudo(LUZ), senha="1234")
    monta("conta-de-luz-sem-debito.pdf", conteudo(LUZ_SEM_DEBITO))
    monta("extrato-santander.pdf", [conteudo(EXTRATO_P1), conteudo(EXTRATO_P2)], senha="1234")
    monta("extrato-santander-soma-errada.pdf", [conteudo(EXTRATO_ERRADO_P1), conteudo(EXTRATO_P2)])
    monta("fatura-santander.pdf", [conteudo(FATURA_P1), conteudo(FATURA_P2)])
    monta("fatura-inter.pdf", [conteudo(p) for p in (FATURA_INTER_P1, FATURA_INTER_P2, FATURA_INTER_P3, FATURA_INTER_P4)], senha="1234")
    monta("conta-de-gas.pdf", conteudo(GAS))
    monta("conta-de-internet.pdf", conteudo(INTERNET))
    with open(os.path.join(PASTA, "extrato-inter.csv"), "wb") as f:
        f.write(INTER_CSV.replace("\n", "\r\n").encode("cp1252"))
    print("PDFs de teste gerados em", PASTA)
