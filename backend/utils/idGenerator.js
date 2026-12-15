async function nextPrefixedId(executor, tableName, columnName, prefix, padLength = 3) {
  const [rows] = await executor.query(
    `SELECT ${columnName} AS id FROM ${tableName} WHERE ${columnName} LIKE ? ORDER BY LENGTH(${columnName}) DESC, ${columnName} DESC LIMIT 1`,
    [`${prefix}%`]
  );

  let maxNum = 0;
  if (rows.length > 0 && rows[0].id) {
    const match = String(rows[0].id).match(/(\d+)$/);
    if (match) {
      maxNum = parseInt(match[1], 10);
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(padLength, "0")}`;
}

function todayISO() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function addDaysISO(dateStr, days) {
  const d = new Date(dateStr + "T00:00:00");
  d.setDate(d.getDate() + Number(days));
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function diffDaysISO(laterStr, earlierStr) {
  const d1 = new Date(laterStr + "T00:00:00");
  const d2 = new Date(earlierStr + "T00:00:00");
  return Math.floor((d1 - d2) / (1000 * 60 * 60 * 24));
}

module.exports = {
  nextPrefixedId,
  todayISO,
  addDaysISO,
  diffDaysISO
};
