
import * as svc from './excel.service.js';
import { mappingField } from './excel.validator.js';
import { ok, pageMeta } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';

export const preview = async (req, res) => {
  if (!req.file) throw ApiError.badRequest('Choose an Excel file to upload');
  const mapping = mappingField.parse(req.body?.mapping);
  ok(res, await svc.preview(req.file.buffer, req.file.originalname, mapping, req.user.workspace));
};

export const validate = async (req, res) =>
  ok(res, await svc.validateRows(req.body.rows, req.user.workspace));

export const importRows = async (req, res) =>
  ok(res, await svc.importRows(req.body, req.user));

export const history = async (req, res) => {
  const r = await svc.history(req.validatedQuery, req.user.workspace);
  ok(res, r.items, pageMeta(r, r.total));
};

export const detail = async (req, res) =>
  ok(res, await svc.historyDetail(req.params.id, req.user.workspace));

export const original = async (req, res) => {
  const { buffer, fileName } = await svc.originalAsXlsx(req.params.id, req.user.workspace);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="original-${fileName.replace(/[^\w.-]/g, '_')}.xlsx"`);
  res.send(buffer);
};

export const template = async (req, res) => {
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="raza-motors-inventory-template.xlsx"');
  res.send(svc.templateXlsx());
};
