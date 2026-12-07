import * as XLSX from 'xlsx'
import type { UploadedFile } from '../grist-api.ts'
import type { SeedAttachment, SpreadsheetLine } from './data.ts'

function ademeSpreadsheet(lines: SpreadsheetLine[]): Buffer {
    const rows = [
        ['Plan d’approvisionnement – document fictif pour les tests E2E'],
        [],
        [
            'Fournisseur',
            'Sous catégorie',
            'Tonnage (t MV/an)',
            'Répartition approximative des provenances',
            'PCI (MWh/t)',
        ],
        ...lines.map((line) => [
            line.fournisseur,
            line.ressource,
            line.tonnage,
            line.repartition,
            2.5,
        ]),
        [
            'TOTAL',
            '',
            lines.reduce((total, line) => total + line.tonnage, 0),
            '',
            '',
        ],
    ]

    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(
        workbook,
        XLSX.utils.aoa_to_sheet(rows),
        'Fournisseurs'
    )
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer
}

function onePagePdf(): Buffer {
    return Buffer.from(
        [
            '%PDF-1.4',
            '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
            '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
            '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >> endobj',
            'trailer << /Root 1 0 R >>',
            '%%EOF',
        ].join('\n')
    )
}

export function attachmentFile(attachment: SeedAttachment): UploadedFile {
    if (attachment.kind === 'pdf') {
        return {
            name: attachment.name,
            mimeType: 'application/pdf',
            buffer: onePagePdf(),
        }
    }
    return {
        name: attachment.name,
        mimeType:
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buffer: ademeSpreadsheet(attachment.lines),
    }
}
