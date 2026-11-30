/**
 * Bộ công cụ Xuất Báo cáo Doanh nghiệp (Excel đa trang tính & Báo cáo PDF in ấn chuẩn A4)
 * Hỗ trợ đầy đủ tiếng Việt UTF-8, định dạng tiền tệ số thực trong Excel (dùng được hàm SUM/AVERAGE)
 * và bố cục PDF chuẩn doanh nghiệp có quốc hiệu/thương hiệu, thẻ KPI, bảng biểu và chữ ký.
 */

const escapeXml = (val) => {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
};

const escapeHtml = (val) => {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
};

const sanitizeSheetName = (name, idx) => {
  const cleaned = String(name || `Sheet_${idx + 1}`)
    .replace(/[\\/?*[\]:]/g, ' ')
    .trim()
    .slice(0, 31);
  return cleaned || `Sheet_${idx + 1}`;
};

/**
 * Xuất Workbook Excel (.xls chuẩn SpreadsheetML 2003 mở trực tiếp trên Microsoft Excel, Google Sheets, WPS)
 * Hỗ trợ nhiều Sheet (Tab), tiêu đề báo cáo, header nền tối chữ trắng, định dạng tiền tệ & số nguyên.
 *
 * @param {Object} options
 * @param {string} options.filename - Tên file tải về (ví dụ: 'BaoCao_DoanhThu_Vietual.xls')
 * @param {Array} options.sheets - Danh sách các sheet:
 *   [{ name, title, subtitle, columns: [{ header, width, type: 'string'|'number'|'currency'|'percent' }], rows: [[...]] }]
 */
export function exportExcelWorkbook({ filename = 'Vietual_Report.xls', sheets = [] }) {
  const finalFilename = filename.endsWith('.xls') ? filename : `${filename}.xls`;
  const exportedAt = new Date().toLocaleString('vi-VN');

  const worksheetsXml = sheets
    .map((sheet, idx) => {
      const sheetName = escapeXml(sanitizeSheetName(sheet.name, idx));
      const cols = sheet.columns || [];
      const colCount = Math.max(1, cols.length);

      const columnsXml = cols
        .map((c) => `<Column ss:AutoFitWidth="0" ss:Width="${c.width || 135}"/>`)
        .join('');

      const titleRowXml = sheet.title
        ? `<Row ss:Height="28">
            <Cell ss:MergeAcross="${colCount - 1}" ss:StyleID="TitleBanner">
              <Data ss:Type="String">${escapeXml(sheet.title)}</Data>
            </Cell>
          </Row>`
        : '';

      const subtitleText = [sheet.subtitle, `Thời điểm trích xuất: ${exportedAt}`]
        .filter(Boolean)
        .join('  |  ');

      const subtitleRowXml = `<Row ss:Height="20">
          <Cell ss:MergeAcross="${colCount - 1}" ss:StyleID="SubtitleBanner">
            <Data ss:Type="String">${escapeXml(subtitleText)}</Data>
          </Cell>
        </Row>
        <Row ss:Height="10"/>`;

      const headerRowXml = `<Row ss:Height="24">
        ${cols
          .map(
            (c) =>
              `<Cell ss:StyleID="TableHeader"><Data ss:Type="String">${escapeXml(c.header)}</Data></Cell>`
          )
          .join('')}
      </Row>`;

      const dataRowsXml = (sheet.rows || [])
        .map((row, rIdx) => {
          const isEven = rIdx % 2 === 1;
          const cellsXml = cols
            .map((col, cIdx) => {
              const rawVal = row[cIdx];
              const colType = col.type || 'string';

              if (
                (colType === 'number' || colType === 'currency' || colType === 'percent') &&
                rawVal !== null &&
                rawVal !== undefined &&
                rawVal !== '' &&
                !Number.isNaN(Number(rawVal))
              ) {
                let styleId = isEven ? 'CellNumberAlt' : 'CellNumber';
                if (colType === 'currency') styleId = isEven ? 'CellCurrencyAlt' : 'CellCurrency';
                if (colType === 'percent') styleId = isEven ? 'CellPercentAlt' : 'CellPercent';
                return `<Cell ss:StyleID="${styleId}"><Data ss:Type="Number">${Number(rawVal)}</Data></Cell>`;
              }

              const textStyle = isEven ? 'CellTextAlt' : 'CellText';
              return `<Cell ss:StyleID="${textStyle}"><Data ss:Type="String">${escapeXml(
                rawVal ?? ''
              )}</Data></Cell>`;
            })
            .join('');

          return `<Row ss:Height="21">${cellsXml}</Row>`;
        })
        .join('');

      return `<Worksheet ss:Name="${sheetName}">
        <Table>
          ${columnsXml}
          ${titleRowXml}
          ${subtitleRowXml}
          ${headerRowXml}
          ${dataRowsXml}
        </Table>
      </Worksheet>`;
    })
    .join('\n');

  const workbookXml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
  <Styles>
    <Style ss:ID="Default" ss:Name="Normal">
      <Alignment ss:Vertical="Center"/>
      <Font ss:FontName="Arial" ss:Size="10" ss:Color="#0F172A"/>
    </Style>
    <Style ss:ID="TitleBanner">
      <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
      <Font ss:FontName="Arial" ss:Size="13" ss:Bold="1" ss:Color="#0F172A"/>
      <Interior ss:Color="#EFF6FF" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="SubtitleBanner">
      <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
      <Font ss:FontName="Arial" ss:Size="9.5" ss:Italic="1" ss:Color="#475569"/>
      <Interior ss:Color="#F8FAFC" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="TableHeader">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
      <Font ss:FontName="Arial" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#0F172A" ss:Pattern="Solid"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#334155"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#334155"/>
      </Borders>
    </Style>
    <Style ss:ID="CellText">
      <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
    </Style>
    <Style ss:ID="CellTextAlt">
      <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
      <Interior ss:Color="#F8FAFC" ss:Pattern="Solid"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
    </Style>
    <Style ss:ID="CellNumber">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <NumberFormat ss:Format="#,##0"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
    </Style>
    <Style ss:ID="CellNumberAlt">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Interior ss:Color="#F8FAFC" ss:Pattern="Solid"/>
      <NumberFormat ss:Format="#,##0"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
    </Style>
    <Style ss:ID="CellCurrency">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Font ss:FontName="Arial" ss:Size="10" ss:Bold="1" ss:Color="#0F172A"/>
      <NumberFormat ss:Format="#,##0 &quot;₫&quot;"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
    </Style>
    <Style ss:ID="CellCurrencyAlt">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Font ss:FontName="Arial" ss:Size="10" ss:Bold="1" ss:Color="#0F172A"/>
      <Interior ss:Color="#F8FAFC" ss:Pattern="Solid"/>
      <NumberFormat ss:Format="#,##0 &quot;₫&quot;"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
    </Style>
    <Style ss:ID="CellPercent">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <NumberFormat ss:Format="0.0&quot;%&quot;"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
    </Style>
    <Style ss:ID="CellPercentAlt">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Interior ss:Color="#F8FAFC" ss:Pattern="Solid"/>
      <NumberFormat ss:Format="0.0&quot;%&quot;"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
    </Style>
  </Styles>
  ${worksheetsXml}
</Workbook>`;

  const blob = new Blob([`\uFEFF${workbookXml}`], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', finalFilename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Kết xuất Báo cáo PDF chuẩn A4 ngang (Landscape) thông qua trình kết xuất in ấn vector của trình duyệt.
 * Có cơ chế fallback sang iframe ẩn nếu trình duyệt chặn cửa sổ mới.
 *
 * @param {Object} config
 * @param {string} config.documentTitle - Tên file gợi ý khi bấm Save as PDF
 * @param {string} config.reportTitle - Tiêu đề lớn của báo cáo
 * @param {string} config.subtitle - Mô tả đơn vị / kỳ báo cáo
 * @param {Array} config.kpis - [{ label, value, subtext }]
 * @param {Array} config.tables - [{ title, headers: [{ label, align }], rows: [[...]] }]
 * @param {string} config.signerRole - Nhãn người xác nhận cuối trang
 */
export function exportPDFReport({
  documentTitle = 'Vietual_Report',
  reportTitle = 'BÁO CÁO THỐNG KÊ & DOANH THU',
  subtitle = '',
  kpis = [],
  tables = [],
  signerRole = 'Ban Quản trị Hệ thống Vietual',
}) {
  const exportedAt = new Date().toLocaleString('vi-VN');

  const kpiHtml = kpis.length
    ? `<div class="kpi-grid">
        ${kpis
          .map(
            (k) => `<div class="kpi-card">
              <div class="kpi-label">${escapeHtml(k.label)}</div>
              <div class="kpi-value">${escapeHtml(k.value)}</div>
              ${k.subtext ? `<div class="kpi-sub">${escapeHtml(k.subtext)}</div>` : ''}
            </div>`
          )
          .join('')}
      </div>`
    : '';

  const tablesHtml = tables
    .map((tbl) => {
      const headers = tbl.headers || [];
      const rows = tbl.rows || [];
      return `<div class="section">
        <h3 class="section-title">${escapeHtml(tbl.title)}</h3>
        <table>
          <thead>
            <tr>
              ${headers
                .map(
                  (h) =>
                    `<th style="text-align:${h.align || 'left'}">${escapeHtml(
                      typeof h === 'string' ? h : h.label
                    )}</th>`
                )
                .join('')}
            </tr>
          </thead>
          <tbody>
            ${
              rows.length === 0
                ? `<tr><td colspan="${headers.length}" style="text-align:center;color:#64748b;padding:14px">Không có dữ liệu phát sinh trong kỳ báo cáo.</td></tr>`
                : rows
                    .map(
                      (r) =>
                        `<tr>${r
                          .map((cell, idx) => {
                            const align = headers[idx]?.align || 'left';
                            return `<td style="text-align:${align}">${escapeHtml(cell)}</td>`;
                          })
                          .join('')}</tr>`
                    )
                    .join('')
            }
          </tbody>
        </table>
      </div>`;
    })
    .join('');

  const htmlDoc = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(documentTitle)}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm 14mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body {
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #0f172a;
      font-size: 11.5px;
      line-height: 1.45;
      background: #ffffff;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .brand {
      font-size: 18px;
      font-weight: 900;
      letter-spacing: -0.5px;
      color: #0f172a;
    }
    .brand span { color: #2563eb; }
    .report-title {
      font-size: 17px;
      font-weight: 800;
      margin: 4px 0 2px;
      color: #0f172a;
      text-transform: uppercase;
    }
    .subtitle { color: #475569; font-size: 11.5px; }
    .meta-right { text-align: right; font-size: 11px; color: #475569; }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 18px;
    }
    .kpi-card {
      border: 1px solid #cbd5e1;
      border-left: 4px solid #2563eb;
      border-radius: 8px;
      padding: 10px 12px;
      background: #f8fafc;
    }
    .kpi-label { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #64748b; }
    .kpi-value { font-size: 15px; font-weight: 800; color: #0f172a; margin-top: 3px; }
    .kpi-sub { font-size: 10px; color: #475569; margin-top: 2px; }
    .section { margin-bottom: 18px; page-break-inside: auto; }
    .section-title {
      font-size: 13px;
      font-weight: 800;
      color: #0f172a;
      margin: 0 0 8px;
      padding-left: 8px;
      border-left: 3px solid #0f172a;
    }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th {
      background: #0f172a;
      color: #ffffff;
      font-weight: 700;
      padding: 7px 9px;
      border: 1px solid #0f172a;
    }
    td {
      padding: 6px 9px;
      border: 1px solid #cbd5e1;
      color: #1e293b;
    }
    tbody tr:nth-child(even) td { background: #f8fafc; }
    tr { page-break-inside: avoid; }
    .footer-sign {
      margin-top: 22px;
      display: flex;
      justify-content: space-between;
      page-break-inside: avoid;
      font-size: 11px;
      color: #334155;
    }
    .no-print-bar {
      background: #0f172a;
      color: #fff;
      padding: 10px 18px;
      margin-bottom: 16px;
      border-radius: 8px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .print-btn {
      background: #2563eb;
      color: #fff;
      border: none;
      border-radius: 6px;
      padding: 7px 14px;
      font-weight: 700;
      cursor: pointer;
    }
    @media print { .no-print-bar { display: none !important; } }
  </style>
</head>
<body>
  <div class="no-print-bar">
    <span>Xem trước bản xuất PDF chuẩn A4 — Chọn <strong>"Save as PDF / Lưu dưới dạng PDF"</strong> trong hộp thoại in.</span>
    <button class="print-btn" onclick="window.print()">Lưu PDF / In ngay</button>
  </div>
  <div class="header">
    <div>
      <div class="brand">VIET<span>UAL</span> ENTERPRISE ANALYTICS</div>
      <div class="report-title">${escapeHtml(reportTitle)}</div>
      <div class="subtitle">${escapeHtml(subtitle)}</div>
    </div>
    <div class="meta-right">
      <div><strong>Ngày giờ lập báo cáo:</strong> ${escapeHtml(exportedAt)}</div>
      <div><strong>Đơn vị tiền tệ:</strong> Đồng Việt Nam (VND)</div>
    </div>
  </div>
  ${kpiHtml}
  ${tablesHtml}
  <div class="footer-sign">
    <div>Hệ thống Du lịch &amp; Đời sống Expat Vietual — Báo cáo trích xuất tự động từ cơ sở dữ liệu thực tế.</div>
    <div style="text-align:center;min-width:200px">
      <strong>${escapeHtml(signerRole)}</strong><br/>
      <span style="color:#64748b;font-size:10px">(Ký, ghi rõ họ tên / Đóng dấu)</span>
    </div>
  </div>
  <script>
    window.onload = function () {
      setTimeout(function () { window.focus(); window.print(); }, 250);
    };
  </script>
</body>
</html>`;

  const printWin = window.open('', '_blank', 'width=1120,height=800');
  if (printWin && printWin.document) {
    printWin.document.open();
    printWin.document.write(htmlDoc);
    printWin.document.close();
    return true;
  }

  // Fallback sang iframe ẩn nếu popup bị trình duyệt chặn
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(htmlDoc);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => document.body.removeChild(iframe), 2000);
    }, 350);
  }
  return true;
}
