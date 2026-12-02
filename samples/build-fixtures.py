#!/usr/bin/env python3
"""Rebuild the original, deterministic DOCX sample without dependencies."""
from pathlib import Path
from xml.sax.saxutils import escape
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
CT = 'http://schemas.openxmlformats.org/package/2006/content-types'
REL = 'http://schemas.openxmlformats.org/package/2006/relationships'
OFF = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
DOC = 'application/vnd.openxmlformats-officedocument.wordprocessingml'
XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'


def paragraph(runs, heading=False):
    props = '<w:pPr><w:pStyle w:val="Heading1"/></w:pPr>' if heading else ''
    body = ''.join('<w:r>' + ('<w:rPr><w:b/></w:rPr>' if bold else '')
                   + '<w:t xml:space="preserve">' + escape(text) + '</w:t></w:r>'
                   for text, bold in runs)
    return '<w:p>' + props + body + '</w:p>'


parts = {
    '[Content_Types].xml': f'<Types xmlns="{CT}">'
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    '<Default Extension="xml" ContentType="application/xml"/>'
    f'<Override PartName="/word/document.xml" ContentType="{DOC}.document.main+xml"/>'
    f'<Override PartName="/word/styles.xml" ContentType="{DOC}.styles+xml"/>'
    '</Types>',
    '_rels/.rels': f'<Relationships xmlns="{REL}">'
    f'<Relationship Id="rId1" Type="{OFF}/officeDocument" Target="word/document.xml"/>'
    '</Relationships>',
    'word/_rels/document.xml.rels': f'<Relationships xmlns="{REL}">'
    f'<Relationship Id="rId1" Type="{OFF}/styles" Target="styles.xml"/>'
    '</Relationships>',
    'word/styles.xml': f'<w:styles xmlns:w="{W}">'
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>'
    '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/>'
    '<w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr>'
    '<w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style></w:styles>',
    'word/document.xml': f'<w:document xmlns:w="{W}"><w:body>' + ''.join([
        paragraph([('Harbor Light briefing', False)], heading=True),
        paragraph([('Friday tide watch. ', True), ('Meet at the east pier at nine.', False)]),
        paragraph([('Bring the paper tide chart and a spare pencil.', False)]),
        paragraph([('If the pier is closed, use the public landing.', False)]),
    ]) + '<w:sectPr/></w:body></w:document>',
}

output = Path(__file__).resolve().with_name('harbor-briefing.docx')
with ZipFile(output, 'w', compression=ZIP_DEFLATED) as archive:
    for path, content in parts.items():
        item = ZipInfo(path, date_time=(2020, 1, 1, 0, 0, 0))
        archive.writestr(item, (XML + content).encode('utf-8'), compress_type=ZIP_DEFLATED)
print(output.name)
