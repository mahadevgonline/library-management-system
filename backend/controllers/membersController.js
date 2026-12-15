const membersService = require("../services/membersService");
const { asyncHandler } = require("../utils/errors");

const list = asyncHandler(async (req, res) => {
  const result = await membersService.listMembers(req.query);
  res.json({ success: true, ...result });
});

const getById = asyncHandler(async (req, res) => {
  const member = await membersService.getMemberById(req.params.id);
  res.json({ success: true, member });
});

const create = asyncHandler(async (req, res) => {
  const member = await membersService.createMember(req.body || {});
  res.status(201).json({ success: true, member });
});

const update = asyncHandler(async (req, res) => {
  const member = await membersService.updateMember(req.params.id, req.body || {});
  res.json({ success: true, member });
});

const remove = asyncHandler(async (req, res) => {
  const result = await membersService.deleteMember(req.params.id);
  res.json({
    success: true,
    message: result.deactivated
      ? "Member deactivated (borrowing history preserved)."
      : "Member deleted successfully.",
    ...result
  });
});

module.exports = { list, getById, create, update, remove };
