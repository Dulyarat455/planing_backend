const { PrismaClient } = require('@prisma/client');
const ExcelJS = require('exceljs');
const prisma = new PrismaClient();

// Example data for direct API calls. The report page sends its currently filtered rows.
const sampleRecords = [
    { timestamp: '2026-11-30T08:40:00+07:00', machine: 'A6', field: 'Stamping', previousValue: '1917-700', nextValue: '1917-802 + 2617-751', name: 'ข้อมูลตัวอย่าง', empNo: 'DEMO-001', section: 'PD', group: 'Lamination', demo: true },
    { timestamp: '2026-11-30T09:15:00+07:00', machine: 'A10', field: 'QC', previousValue: 'OK', nextValue: 'รอตรวจ', name: 'ข้อมูลตัวอย่าง', empNo: 'DEMO-002', section: 'QC', group: 'General', demo: true },
    { timestamp: '2026-11-30T10:05:00+07:00', machine: 'B13', field: 'Stand By 1', previousValue: '1917-773', nextValue: '1917-773 + 2617-760', name: 'ข้อมูลตัวอย่าง', empNo: 'DEMO-003', section: 'PC', group: 'Stator', demo: true },
    { timestamp: '2026-11-30T11:20:00+07:00', machine: 'C12', field: 'Speed (SPM)', previousValue: '350', nextValue: '400', name: 'ข้อมูลตัวอย่าง', empNo: 'DEMO-001', section: 'PD', group: 'Lamination', demo: true },
];
const columns = [
    { header: 'วันที่ / เวลา', key: 'timestamp', width: 22 },
    { header: 'M/C No.', key: 'machine', width: 14 },
    { header: 'Field / รายการ', key: 'field', width: 22 },
    { header: 'ค่าเดิม', key: 'previousValue', width: 28 },
    { header: 'ค่าใหม่', key: 'nextValue', width: 30 },
    { header: 'ผู้บันทึก', key: 'name', width: 23 },
    { header: 'รหัสพนักงาน', key: 'empNo', width: 19 },
    { header: 'Section', key: 'section', width: 15 },
    { header: 'Group', key: 'group', width: 19 },
    { header: 'ประเภท', key: 'type', width: 16 },
];
const asText = value => typeof value === 'string' ? value.slice(0, 500) : '';

module.exports = {
    list: async (req, res) => {
        try {
            const rows = await prisma.locTransactionMachine.findMany({ where: { status: 'use' } });
            return res.send({ results: rows });
        } catch (e) {
            return res.status(500).send({ error: e.message });
        }
    },
    exportExcel: async (req, res) => {
        try {
            if (req.body?.records !== undefined && (!Array.isArray(req.body.records) || req.body.records.length > 10000)) {
                return res.status(400).send({ error: 'records must be an array of at most 10000 rows' });
            }
            const records = req.body?.records ?? sampleRecords;
            const workbook = new ExcelJS.Workbook();
            workbook.creator = 'Planning for Lamination';
            workbook.created = new Date();
            const sheet = workbook.addWorksheet('Machine Change Report', {
                views: [{ state: 'frozen', ySplit: 5 }],
                pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
            });
            sheet.columns = columns;
            sheet.mergeCells('A1:J2');
            const title = sheet.getCell('A1');
            title.value = 'MACHINE CHANGE REPORT';
            title.font = { name: 'Aptos Display', size: 18, bold: true, color: { argb: 'FFFFFFFF' } };
            title.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF173B59' } };
            title.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
            sheet.getRow(1).height = 22;
            sheet.getRow(2).height = 17;
            sheet.mergeCells('A3:J3');
            const summary = sheet.getCell('A3');
            summary.value = `รายการทั้งหมด ${records.length} รายการ  |  สร้างไฟล์ ${new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'medium', timeStyle: 'short' }).format(new Date())}`;
            summary.font = { name: 'Aptos', size: 11, color: { argb: 'FF28536D' } };
            summary.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F3F7' } };
            summary.alignment = { vertical: 'middle', indent: 2 };
            sheet.getRow(3).height = 28;
            sheet.getRow(4).height = 10;
            const header = sheet.getRow(5);
            columns.forEach((column, index) => {
                const cell = header.getCell(index + 1);
                cell.value = column.header;
                cell.font = { name: 'Aptos', bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF24647E' } };
                cell.alignment = { vertical: 'middle', wrapText: true, indent: 1 };
            });
            header.height = 30;
            records.forEach((record, index) => {
                const row = sheet.getRow(index + 6);
                const date = new Date(record.timestamp);
                const values = [
                    // Excel has no timezone; shift to the plant's Bangkok wall time.
                    Number.isNaN(date.getTime()) ? '' : new Date(date.getTime() + 7 * 60 * 60 * 1000),
                    asText(record.machine), asText(record.field), asText(record.previousValue),
                    asText(record.nextValue), asText(record.name), asText(record.empNo),
                    asText(record.section), asText(record.group), record.demo ? 'ตัวอย่าง' : 'บันทึกจริง',
                ];
                values.forEach((value, column) => {
                    const cell = row.getCell(column + 1);
                    cell.value = value;
                    cell.font = { name: 'Aptos', size: 10, color: { argb: column === 4 ? 'FF08775E' : 'FF294B5D' }, bold: column === 1 || column === 4 };
                    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: index % 2 === 0 ? 'FFFFFFFF' : 'FFF0F7FA' } };
                    cell.alignment = { vertical: 'middle', wrapText: true, indent: 1 };
                    cell.border = { bottom: { style: 'hair', color: { argb: 'FFDCE8EE' } } };
                });
                row.getCell(1).numFmt = 'dd/mm/yyyy hh:mm';
                row.height = 34;
            });
            sheet.autoFilter = { from: 'A5', to: `J${Math.max(6, records.length + 5)}` };
            sheet.printTitlesRow = '1:5';
            const buffer = await workbook.xlsx.writeBuffer();
            res.set({
                'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition': `attachment; filename="machine-change-report-${new Date().toISOString().slice(0, 10)}.xlsx"`,
                'Content-Length': buffer.length,
            });
            return res.send(buffer);
        } catch (e) {
            return res.status(500).send({ error: e.message });
        }
    },
};
