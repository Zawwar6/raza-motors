import { runReport, CATALOG } from './reports.catalog.js';
import { dashboard } from './reports.dashboard.js';
import { toXlsx, toPdf } from './reports.export.js';
import { ok } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';

export const catalog = async (req, res) =>
  ok(res, Object.entries(CATALOG).map(([key, d]) => ({ key, title: d.title, description: d.description, noDates: !!d.noDates, groupable: !!d.groupable })));
export const dash = async (req, res) =>
  ok(res, await dashboard(req.validatedQuery, req.user.workspace));
export const run = async (req, res) => {
  const { format = 'json', ...filters } = req.validatedQuery;
  const report = await runReport(
  req.params.type,
  filters,
  req.user.workspace
);
  if (!report) throw ApiError.notFound('Unknown report');
  if (format === 'xlsx') {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${report.key}.xlsx"`);
    return res.send(toXlsx(report));
  }
  if (format === 'pdf') {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${report.key}.pdf"`);
    return res.send(await toPdf(report));
  }
  return ok(res, report);
};
