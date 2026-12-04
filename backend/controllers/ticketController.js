const IncidentTicket = require('../models/IncidentTicket');
const ScanRecord = require('../models/ScanRecord');
const { logAudit } = require('../utils/audit');
const { createNotification } = require('../utils/notificationService');
const { emitToRole } = require('../utils/socket');

const parsePagination = (req) => {
  const page = Math.max(1, parseInt(req.query.page || '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '10', 10)));
  return { page, limit, skip: (page - 1) * limit };
};

const createTicket = async (req, res, next) => {
  try {
    const { scanId, category, title, description } = req.body;
    if (!scanId || !category || !title) { res.status(400); throw new Error('scanId, category, and title are required'); }
    const scan = await ScanRecord.findById(scanId);
    if (!scan) { res.status(404); throw new Error('Scan not found'); }
    const isOwner = scan.user && scan.user.toString() === req.user._id.toString();
    const isPrivileged = ['analyst', 'super_admin'].includes(req.user.role);
    if (!isOwner && !isPrivileged) { res.status(403); throw new Error('Forbidden'); }

    const ticket = await IncidentTicket.create({
      scan: scan._id, reportedBy: req.user._id, category: String(category).trim(),
      title: String(title).trim(), description: String(description || '').trim(),
      watchers: [req.user._id],
    });
    await logAudit({ actor: req.user, action: 'ticket.create', targetEntity: 'IncidentTicket', targetId: ticket._id, req });
    emitToRole('analyst', 'ticket:created', { ticketId: ticket._id.toString(), title: ticket.title, status: ticket.status });
    emitToRole('super_admin', 'ticket:created', { ticketId: ticket._id.toString(), title: ticket.title, status: ticket.status });
    res.status(201).json({ ticket });
  } catch (error) { next(error); }
};

const listTickets = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req);
    const { status, category, search, scope } = req.query;
    const filter = {};
    const isPrivileged = ['analyst', 'super_admin'].includes(req.user.role);
    if (!(isPrivileged && scope === 'all')) filter.reportedBy = req.user._id;
    if (status) filter.status = String(status);
    if (category) filter.category = String(category);
    if (search) filter.title = { $regex: String(search), $options: 'i' };

    const [total, data] = await Promise.all([
      IncidentTicket.countDocuments(filter),
      IncidentTicket.find(filter)
        .populate('reportedBy', 'name email role')
        .populate('assignedAnalyst', 'name email role')
        .populate('scan', 'type target verdict riskScore createdAt')
        .sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    ]);
    res.status(200).json({ data, pagination: { total, page, pages: Math.ceil(total / limit) || 1, limit } });
  } catch (error) { next(error); }
};

const getTicket = async (req, res, next) => {
  try {
    const ticket = await IncidentTicket.findById(req.params.id)
      .populate('reportedBy', 'name email role')
      .populate('assignedAnalyst', 'name email role')
      .populate('scan');
    if (!ticket) { res.status(404); throw new Error('Ticket not found'); }
    const isOwner = ticket.reportedBy._id.toString() === req.user._id.toString();
    const isPrivileged = ['analyst', 'super_admin'].includes(req.user.role);
    if (!isOwner && !isPrivileged) { res.status(403); throw new Error('Forbidden'); }
    res.status(200).json({ ticket });
  } catch (error) { next(error); }
};

const updateTicket = async (req, res, next) => {
  try {
    const ticket = await IncidentTicket.findById(req.params.id).populate('reportedBy', 'name email');
    if (!ticket) { res.status(404); throw new Error('Ticket not found'); }
    const isPrivileged = ['analyst', 'super_admin'].includes(req.user.role);
    const isOwner = ticket.reportedBy._id.toString() === req.user._id.toString();
    if (!isPrivileged && !isOwner) { res.status(403); throw new Error('Forbidden'); }

    const { status, assignedAnalyst, analystNotes, category, title, description } = req.body;
    if (isPrivileged) {
      if (status) ticket.status = String(status);
      if (assignedAnalyst !== undefined) ticket.assignedAnalyst = assignedAnalyst || null;
      if (analystNotes !== undefined) ticket.analystNotes = String(analystNotes);
    }
    if (isOwner || isPrivileged) {
      if (category) ticket.category = String(category).trim();
      if (title) ticket.title = String(title).trim();
      if (description !== undefined) ticket.description = String(description).trim();
    }
    if (isPrivileged && !ticket.watchers.some((w) => w.toString() === req.user._id.toString())) ticket.watchers.push(req.user._id);

    await ticket.save();
    await logAudit({ actor: req.user, action: 'ticket.update', targetEntity: 'IncidentTicket', targetId: ticket._id, req, metadata: { status: ticket.status } });

    const notifTargets = new Set([ticket.reportedBy._id.toString(), ...ticket.watchers.map((w) => w.toString())]);
    for (const uid of notifTargets) {
      await createNotification({
        user: uid,
        title: 'Incident ticket updated',
        message: `Ticket "${ticket.title}" is now ${ticket.status}.`,
        type: ticket.status === 'resolved' ? 'success' : 'info',
        metadata: { ticketId: ticket._id.toString(), status: ticket.status },
      });
    }
    emitToRole('super_admin', 'ticket:updated', { ticketId: ticket._id.toString(), status: ticket.status });
    res.status(200).json({ ticket });
  } catch (error) { next(error); }
};

module.exports = { createTicket, listTickets, getTicket, updateTicket };
