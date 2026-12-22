/** Tiny helper to build WHERE clauses with auto-numbered $n parameters. Use `?` as the placeholder. */
export class Where {
  constructor() {
    this.parts = [];
    this.params = [];
  }

  add(sql, ...vals) {
    let i = 0;

    this.parts.push(
      sql.replace(/\?/g, () => {
        this.params.push(vals[i++]);
        return `$${this.params.length}`;
      })
    );

    return this;
  }

  get clause() {
    return this.parts.length
      ? `where ${this.parts.join(' and ')}`
      : '';
  }
}

/** Escape LIKE wildcards in user input and wrap for a "contains" match. */
export const contains = (s) =>
  `%${String(s).trim().replace(/[\\%_]/g, '\\$&')}%`;

export const startsWith = (s) =>
  `${String(s).trim().replace(/[\\%_]/g, '\\$&')}%`;

/** Lowercase, alphanumeric only. */
export const normalizeCode = (s) =>
  String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

export const pick = (obj, keys) =>
  Object.fromEntries(
    keys
      .filter((k) => obj[k] !== undefined)
      .map((k) => [k, obj[k]])
  );

/** Build dynamic UPDATE assignments from a whitelisted object. */
export const buildSet = (data, startIndex = 1) => {
  const keys = Object.keys(data);

  return {
    sql: keys.map((k, i) => `${k} = $${startIndex + i}`).join(', '),
    params: keys.map((k) => data[k]),
    keys
  };
};

/** Insert an audit log with its workspace. */
export const audit = (
  client,
  userId,
  action,
  entity,
  entityId,
  details = {},
  workspace
) =>
  client.query(
    `insert into audit_logs(
       user_id, action, entity, entity_id, details, workspace
     )
     values ($1,$2,$3,$4,$5,$6)`,
    [
      userId || null,
      action,
      entity,
      entityId ? String(entityId) : null,
      JSON.stringify(details),
      workspace ?? null
    ]
  );