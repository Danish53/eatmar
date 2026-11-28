const spreadsheetNamespace = 'urn:schemas-microsoft-com:office:spreadsheet'
const xmlEntities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }

function parseCsv(text) {
  const rows = []
  let row = []
  let value = ''
  let quoted = false
  let closed = false
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        value += '"'
        index++
      } else if (char === '"') {
        quoted = false
        closed = true
      } else value += char
    } else if (char === ',' || char === '\r' || char === '\n') {
      row.push(value)
      value = ''
      closed = false
      if (char !== ',') {
        rows.push(row)
        row = []
        if (char === '\r' && text[index + 1] === '\n') index++
      }
    } else if (char === '"' && !value && !closed) {
      quoted = true
    } else {
      if (closed || char === '"') throw new Error('The CSV contains invalid quotation marks.')
      value += char
    }
  }
  if (quoted) throw new Error('A quoted CSV field is incomplete.')
  if (row.length || value || closed) rows.push([...row, value])
  return rows
}

function parseExcelXml(text) {
  if (/<!DOCTYPE/i.test(text)) throw new Error('Use a standard Excel XML Spreadsheet file.')
  const document = new DOMParser().parseFromString(text, 'application/xml')
  const get = (element, name) => [...element.getElementsByTagNameNS(spreadsheetNamespace, name)]
  const worksheet = get(document, 'Worksheet')[0]
  if (!worksheet) throw new Error('Save the workbook as XML Spreadsheet 2003 (.xml).')
  return get(worksheet, 'Row').map((row) => {
    const values = []
    for (const cell of get(row, 'Cell')) {
      const index = Number(cell.getAttributeNS(spreadsheetNamespace, 'Index') ?? values.length + 1)
      if (!Number.isInteger(index) || index < 1 || index > 100) throw new Error('The Excel sheet exceeds the supported column limit.')
      values[index - 1] = get(cell, 'Data')[0]?.textContent ?? ''
    }
    return Array.from(values, (value) => value ?? '')
  })
}

export async function readMasterFile(file) {
  if (file.size > 2_000_000) throw new Error('Choose a file under 2 MB.')
  const text = (await file.text()).replace(/^\uFEFF/, '')
  const rows = /\.xml$/i.test(file.name) ? parseExcelXml(text) : /\.csv$/i.test(file.name) ? parseCsv(text) : null
  if (!rows) throw new Error('Choose a CSV or Excel XML Spreadsheet (.xml) file.')
  if (!rows[0]?.some((cell) => cell.trim())) throw new Error('The file must start with a header row.')
  if (rows.length > 1001) throw new Error('Import up to 1,000 data rows at a time.')
  return rows
}

export function downloadMasterFile(name, format, rows) {
  const xml = format === 'excel'
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (match) => xmlEntities[match]).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
  const content = xml
    ? '<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?>' +
      '<Workbook xmlns="' + spreadsheetNamespace + '"><Worksheet xmlns:ss="' + spreadsheetNamespace + '" ss:Name="Master Data"><Table>' +
      rows.map((row) => '<Row>' + row.map((value) => '<Cell><Data ss:Type="String">' + escape(value) + '</Data></Cell>').join('') + '</Row>').join('') +
      '</Table></Worksheet></Workbook>'
    : '\uFEFF' + rows.map((row) => row.map((value) => {
      const safe = String(value ?? '').replace(/^(\s*[=+@-]|[\t\r\n])/, "'$1")
      return '"' + safe.replaceAll('"', '""') + '"'
    }).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([content], { type: xml ? 'application/xml' : 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name + (xml ? '.xml' : '.csv')
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
