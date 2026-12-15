const issuesService = require("../services/issuesService");
const { asyncHandler } = require("../utils/errors");

const list = asyncHandler(async (req, res) => {
  const result = await issuesService.listIssues(req.query);
  res.json({ success: true, ...result });
});

const getById = asyncHandler(async (req, res) => {
  const issue = await issuesService.getIssueById(req.params.id);
  res.json({ success: true, issue });
});

const create = asyncHandler(async (req, res) => {
  const issue = await issuesService.createIssue(req.body || {});
  res.status(201).json({ success: true, transaction: issue });
});

module.exports = { list, getById, create };
