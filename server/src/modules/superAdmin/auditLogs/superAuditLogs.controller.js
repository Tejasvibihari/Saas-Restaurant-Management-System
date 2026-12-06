import * as auditLogService from './superAuditLogs.service.js'

export async function getAuditLogs(request, response) {
    const result = await auditLogService.listAuditLogs(request.query)
    response.json(result)
}

export async function getAuditLog(request, response) {
    const log = await auditLogService.getAuditLog(request.params.id)
    response.json({ log })
}

export async function exportAuditLogs(request, response) {
    const csv = await auditLogService.exportAuditLogsCsv(request.query)
    const stamp = new Date().toISOString().slice(0, 10)
    response.setHeader('Content-Type', 'text/csv; charset=utf-8')
    response.setHeader(
        'Content-Disposition',
        `attachment; filename="super-audit-logs-${stamp}.csv"`,
    )
    response.send(csv)
}
