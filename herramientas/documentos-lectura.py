"""Documentos ficticios para probar la lectura automática de la constancia de situación fiscal (P217; la CURP, sólo como archivo equivocado desde P223).

Imitan sólo lo que lee app/lector-documentos.js: el texto y su orden (en la constancia de RENAPO el dato va antes de su
etiqueta; en la del SAT, «Etiqueta: valor») y quién generó el PDF. No son documentos de nadie: cada hoja dice
«DOCUMENTO FICTICIO · SIN VALIDEZ» y las personas son las de datos/ficticios.json. No se publican: los usa
herramientas/probar-lector.mjs.

Uso: python3 herramientas/documentos-lectura.py   → escribe verificacion/lector/*.pdf
"""
import json
import unicodedata
from pathlib import Path

from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas

RAIZ = Path(__file__).resolve().parent.parent
SALIDA = RAIZ / "verificacion" / "lector"
FICTICIOS = json.loads((RAIZ / "datos" / "ficticios.json").read_text(encoding="utf-8"))["solicitante"]
# Una persona que puede iniciar una solicitud de poda en la prueba (sin acreditación ni trámite en curso), con acento en
# el nombre: RENAPO y el SAT lo escriben sin acento y la comparación lo ignora
UNA = next(p for p in FICTICIOS if p["curp"] == "MUFF950802HNESCB08")
OTRA = FICTICIOS[2]
AVISO = "DOCUMENTO FICTICIO · SIN VALIDEZ · VERSIÓN DE PRUEBA"


def sin_acentos(t):
    return unicodedata.normalize("NFC", "".join(c for c in unicodedata.normalize("NFD", t or "") if unicodedata.category(c) != "Mn" or c == "\u0303"))


def nombre(p):
    return " ".join(sin_acentos(x) for x in (p["nombre"], p["primer_apellido"], p["segundo_apellido"]) if x)


def pdf(archivo, renglones, productor="", creador="", paginas=1):
    c = canvas.Canvas(str(SALIDA / archivo), pagesize=letter)
    # Quién generó el PDF: lo que el lector usa como señal de origen
    c.setCreator(creador)
    c._doc.info.producer = productor
    for n in range(paginas):
        y = 740
        c.setFont("Helvetica-Bold", 10)
        c.drawString(40, y, AVISO)
        y -= 24
        c.setFont("Helvetica", 10)
        for r in renglones if n == 0 else [f"Página {n + 1} de {paginas}"]:
            c.drawString(40, y, r)
            y -= 16
        c.showPage()
    c.save()


def curp(archivo, p, fecha="14 de octubre de 2026", origen=True):
    pdf(archivo, [
        "Clave Única de Registro de Población",
        nombre(p), p["curp"], nombre(p),
        "Clave:", "Nombre", "CURP Certificada: verificada con el Registro Civil",
        f"Ciudad de México, a {fecha}",
    ], creador="JasperReports (report2)" if origen else "Editor ficticio", productor="iText 2.1.7 by 1T3XT" if origen else "Editor ficticio")


def constancia(archivo, p, sello="2026/10/14", estatus="ACTIVO", origen=True):
    rfc = p["curp"][:10] + "AB1"
    pdf(archivo, [
        "CÉDULA DE IDENTIFICACIÓN FISCAL", rfc, "CONSTANCIA DE SITUACIÓN FISCAL",
        "idCIF: 00000000000", "Lugar y Fecha de Emisión",
        "Datos de Identificación del Contribuyente:",
        f"RFC:   {rfc}", f"CURP:   {p['curp']}",
        f"Nombre (s):   {sin_acentos(p['nombre'])}", f"Primer Apellido:   {sin_acentos(p['primer_apellido'])}", f"Segundo Apellido:   {sin_acentos(p['segundo_apellido'])}",
        f"Estatus en el padrón:   {estatus}",
        "Código Postal: 00000   Tipo de Vialidad:   CALLE",
        "Regímenes:", "Régimen   Fecha Inicio   Fecha Fin",
        "Régimen de Sueldos y Salarios e Ingresos Asimilados a Salarios   01/01/2020",
        "Sus datos personales son incorporados y protegidos en los sistemas del SAT.",
        f"Cadena Original Sello:   ||{sello} 10:00:00|{rfc}|CONSTANCIA DE SITUACIÓN FISCAL|",
    ], productor="Oracle XML Publisher 5.6.2" if origen else "Editor ficticio", paginas=2)


def escaneado(archivo):
    # Sin texto: sólo un rectángulo, como una foto o un escaneo
    c = canvas.Canvas(str(SALIDA / archivo), pagesize=letter)
    c.rect(60, 300, 480, 400, stroke=1, fill=0)
    c.showPage()
    c.save()


if __name__ == "__main__":
    SALIDA.mkdir(parents=True, exist_ok=True)
    # La CURP ya no se carga como documento (P223): su constancia queda sólo como archivo equivocado
    curp("curp-coincide.pdf", UNA)
    constancia("constancia-coincide.pdf", UNA)
    constancia("constancia-vieja.pdf", UNA, sello="2024/11/04")
    constancia("constancia-otra-persona.pdf", OTRA, estatus="SUSPENDIDO")
    escaneado("escaneado.pdf")
    (SALIDA / "personas.json").write_text(json.dumps({"una": {k: UNA[k] for k in ("curp", "nombre", "primer_apellido", "segundo_apellido")}}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(list(SALIDA.glob('*.pdf')))} documentos en {SALIDA.relative_to(RAIZ)}")
