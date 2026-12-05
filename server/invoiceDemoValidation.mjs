import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import Saxon from 'saxon-js'

// Compiled with SaxonJS 2.7.0 from the Invoice Transaction stylesheets in
// https://docs.peppol.eu/poac/ae/v1.0.5/pint-ae/resources.zip
const rules = [
  ['Shared invoice rules', new URL('./pint-ae-1.0.5/PINT-UBL-validation-preprocessed.sef.json.gz', import.meta.url)],
  ['UAE invoice rules', new URL('./pint-ae-1.0.5/PINT-jurisdiction-aligned-rules.sef.json.gz', import.meta.url)],
]
const fixture = new URL('../src/features/invoices/demo-ar-001.xml', import.meta.url)
let report

export async function validateDemoInvoice() {
  const sourceText = await readFile(fixture, 'utf8')
  const checks = []
  const issues = []
  for (const [name, path] of rules) {
    const stylesheetText = gunzipSync(await readFile(path)).toString('utf8')
    const { principalResult } = await Saxon.transform({ stylesheetText, sourceText, destination: 'document' }, 'async')
    const failed = Saxon.XPath.evaluate("//*[namespace-uri()='http://purl.oclc.org/dsdl/svrl' and local-name()='failed-assert']", principalResult, { resultForm: 'array' })
    const findings = failed.map(node => {
      const severity = node.getAttribute('flag') || node.getAttribute('role') || 'error'
      return {
        rule: node.getAttribute('id'), category: name, severity,
        result: severity.toLowerCase() === 'warning' ? 'Warning' : 'Failed',
        message: node.textContent.trim(), path: node.getAttribute('location'),
      }
    })
    const failures = findings.filter(issue => issue.result === 'Failed').length
    checks.push({ name, result: failures ? 'Failed' : 'Passed', message: findings.length ? findings.length + ' rule findings' : 'No rule failures or warnings' })
    issues.push(...findings)
  }
  return { passed: checks.every(check => check.result === 'Passed'), checks, issues }
}

export default async function handleInvoiceDemoValidation(request, response) {
  const url = new URL(request.url ?? '/', 'http://localhost')
  const send = (status, data) => {
    response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
    response.end(JSON.stringify(data))
  }
  if (request.method !== 'GET') return send(405, { error: 'Method not allowed.' })
  if (url.searchParams.get('invoice') !== 'sample-ar-1') return send(404, { error: 'No demo XML is available for this invoice.' })
  try {
    report ??= validateDemoInvoice().catch(error => {
      report = undefined
      throw error
    })
    return send(200, await report)
  } catch {
    return send(503, { error: 'The PINT-AE validator is unavailable.' })
  }
}

export function demoValidationPlugin() {
  const mount = server => {
    server.middlewares.use((request, response, next) => {
      if (request.url?.split('?')[0] === '/api/invoice-demo-validation') void handleInvoiceDemoValidation(request, response)
      else next()
    })
  }
  return { name: 'invoice-demo-validation', configureServer: mount, configurePreviewServer: mount }
}

