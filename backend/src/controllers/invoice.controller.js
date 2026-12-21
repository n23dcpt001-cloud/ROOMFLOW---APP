const prisma = require('../config/prisma');
const { sendInvoiceReminderEmail } = require('../services/email.service');
const { generateInvoicePdfBuffer } = require('../services/pdf.service');
const {
  parsePositiveInt,
  parseNonNegativeInt,
  normalizeOptionalString,
  parseDate,
  parseMonth,
  parseYear,
  VALID_INVOICE_STATUSES,
  VALID_PAYMENT_METHODS,
} = require('../utils/validators');

const createHttpError = (statusCode, message) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const getOwnerId = (req) => {
  const ownerId = req.user?.id ?? req.user?.userId;
  if (!ownerId) {
    throw createHttpError(401, 'Không xác định được thông tin người dùng');
  }
  return ownerId;
};

const getTodayUtcStart = () => {
  const now = new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
};

const getDefaultDueDate = (month, year) => {
  const day = 10;
  return new Date(Date.UTC(year, month - 1, day));
};

const isPastDue = (dueDate) => {
  if (!dueDate) return false;
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) return false;
  const dueUtc = Date.UTC(
    due.getUTCFullYear(),
    due.getUTCMonth(),
    due.getUTCDate()
  );
  return dueUtc < getTodayUtcStart();
};

const resolveInvoiceStatus = ({ totalAmount, paidAmount, dueDate }) => {
  if (paidAmount >= totalAmount) return 'PAID';
  if (isPastDue(dueDate)) return 'OVERDUE';
  return 'UNPAID';
};

const generateInvoiceCode = (year, month, contractId) => {
  const mm = String(month).padStart(2, '0');
  const cc = String(contractId).padStart(3, '0');
  return `HD-${year}${mm}-C${cc}`;
};

const INVOICE_INCLUDE = {
  room: {
    select: {
      id: true,
      roomNumber: true,
      floor: true,
      propertyId: true,
      property: {
        select: { id: true, name: true, address: true },
      },
    },
  },
  contract: {
    select: {
      id: true,
      monthlyRent: true,
      electricityPrice: true,
      waterPrice: true,
      status: true,
      tenant: {
        select: { id: true, fullName: true, phone: true, email: true },
      },
    },
  },
  items: {
    orderBy: { id: 'asc' },
  },
  payments: {
    orderBy: { paidAt: 'desc' },
  },
};

const formatInvoice = (invoice) => {
  const paidAmount = (invoice.payments || []).reduce(
    (sum, p) => sum + Number(p.amount || 0),
    0
  );
  const remainingAmount = Math.max(0, Number(invoice.totalAmount || 0) - paidAmount);
  return {
    ...invoice,
    paidAmount,
    remainingAmount,
  };
};

const parseInvoiceItems = (rawItems) => {
  if (rawItems === undefined) {
    return { provided: false, items: [], itemsTotal: 0 };
  }
  if (!Array.isArray(rawItems)) {
    throw createHttpError(400, 'Danh sách khoản thu phát sinh phải là một mảng');
  }

  const items = rawItems.map((item, idx) => {
    const name = normalizeOptionalString(item?.name);
    const amount = parseNonNegativeInt(item?.amount);
    const description = normalizeOptionalString(item?.description);

    if (!name) {
      throw createHttpError(
        400,
        `Khoản thu phát sinh dòng ${idx + 1} thiếu tên khoản thu`
      );
    }
    if (amount === null) {
      throw createHttpError(
        400,
        `Số tiền của khoản "${name}" phải là số nguyên không âm`
      );
    }

    return { name, amount, description };
  });

  const itemsTotal = items.reduce((sum, item) => sum + item.amount, 0);
  return { provided: true, items, itemsTotal };
};

const syncOverdueInvoices = async (ownerId) => {
  const todayUtc = new Date(getTodayUtcStart());
  await prisma.invoice.updateMany({
    where: {
      status: 'UNPAID',
      dueDate: { lt: todayUtc },
      room: { property: { ownerId } },
    },
    data: { status: 'OVERDUE' },
  });
};

const computeUtilityBreakdown = (contract, utilityReading) => {
  const electricUsed = utilityReading
    ? Math.max(0, utilityReading.electricNew - utilityReading.electricOld)
    : 0;
  const waterUsed = utilityReading
    ? Math.max(0, utilityReading.waterNew - utilityReading.waterOld)
    : 0;
  const electricCharge = electricUsed * contract.electricityPrice;
  const waterCharge = waterUsed * contract.waterPrice;

  return {
    hasReading: Boolean(utilityReading),
    utilityReading: utilityReading || null,
    electricUsed,
    waterUsed,
    electricPrice: contract.electricityPrice,
    waterPrice: contract.waterPrice,
    electricCharge,
    waterCharge,
  };
};

// GET /api/invoices
const getInvoices = async (req, res, next) => {
  try {
    const ownerId = getOwnerId(req);
    await syncOverdueInvoices(ownerId);

    const { propertyId, roomId, contractId, month, year, status, search } =
      req.query;

    const where = {
      room: {
        property: { ownerId },
      },
    };

    if (propertyId) {
      const parsedPropertyId = parsePositiveInt(propertyId);
      if (!parsedPropertyId) {
        throw createHttpError(400, 'propertyId không hợp lệ');
      }
      where.room.propertyId = parsedPropertyId;
    }

    if (roomId) {
      const parsedRoomId = parsePositiveInt(roomId);
      if (!parsedRoomId) {
        throw createHttpError(400, 'roomId không hợp lệ');
      }
      where.roomId = parsedRoomId;
    }

    if (contractId) {
      const parsedContractId = parsePositiveInt(contractId);
      if (!parsedContractId) {
        throw createHttpError(400, 'contractId không hợp lệ');
      }
      where.contractId = parsedContractId;
    }

    if (month) {
      const parsedMonth = parseMonth(month);
      if (!parsedMonth) {
        throw createHttpError(400, 'Tháng lọc không hợp lệ (1 - 12)');
      }
      where.month = parsedMonth;
    }

    if (year) {
      const parsedYear = parseYear(year);
      if (!parsedYear) {
        throw createHttpError(400, 'Năm lọc không hợp lệ (2000 - 2100)');
      }
      where.year = parsedYear;
    }

    if (status) {
      if (!VALID_INVOICE_STATUSES.includes(status)) {
        throw createHttpError(400, 'Trạng thái hóa đơn không hợp lệ');
      }
      where.status = status;
    }

    const keyword = normalizeOptionalString(search);
    if (keyword) {
      where.OR = [
        { invoiceCode: { contains: keyword, mode: 'insensitive' } },
        { room: { roomNumber: { contains: keyword, mode: 'insensitive' } } },
        {
          room: {
            property: { name: { contains: keyword, mode: 'insensitive' } },
          },
        },
        {
          contract: {
            tenant: { fullName: { contains: keyword, mode: 'insensitive' } },
          },
        },
        {
          contract: {
            tenant: { phone: { contains: keyword, mode: 'insensitive' } },
          },
        },
      ];
    }

    const invoices = await prisma.invoice.findMany({
      where,
      include: INVOICE_INCLUDE,
      orderBy: [{ year: 'desc' }, { month: 'desc' }, { createdAt: 'desc' }],
    });

    const data = invoices.map(formatInvoice);
    const summary = data.reduce(
      (acc, inv) => {
        acc.count += 1;
        acc.totalAmount += inv.totalAmount;
        acc.paidAmount += inv.paidAmount;
        acc.remainingAmount += inv.remainingAmount;
        if (inv.status === 'PAID') acc.paidCount += 1;
        else if (inv.status === 'OVERDUE') acc.overdueCount += 1;
        else acc.unpaidCount += 1;
        return acc;
      },
      {
        count: 0,
        totalAmount: 0,
        paidAmount: 0,
        remainingAmount: 0,
        paidCount: 0,
        unpaidCount: 0,
        overdueCount: 0,
      }
    );

    return res.json({ success: true, data, summary });
  } catch (err) {
    return next(err);
  }
};

// GET /api/invoices/preview?contractId=&month=&year=
const previewInvoice = async (req, res, next) => {
  try {
    const ownerId = getOwnerId(req);
    const contractId = parsePositiveInt(req.query.contractId);
    const month = parseMonth(req.query.month);
    const year = parseYear(req.query.year);

    if (!contractId) {
      throw createHttpError(400, 'contractId không hợp lệ');
    }
    if (!month) {
      throw createHttpError(400, 'Tháng không hợp lệ (1 - 12)');
    }
    if (!year) {
      throw createHttpError(400, 'Năm không hợp lệ (2000 - 2100)');
    }

    const contract = await prisma.contract.findFirst({
      where: {
        id: contractId,
        room: { property: { ownerId } },
      },
      include: {
        room: {
          select: {
            id: true,
            roomNumber: true,
            property: { select: { id: true, name: true } },
          },
        },
        tenant: {
          select: { id: true, fullName: true, phone: true },
        },
      },
    });

    if (!contract) {
      throw createHttpError(404, 'Không tìm thấy hợp đồng');
    }

    const [existingInvoice, utilityReading] = await Promise.all([
      prisma.invoice.findUnique({
        where: {
          contractId_month_year: { contractId, month, year },
        },
        select: { id: true, invoiceCode: true, status: true },
      }),
      prisma.utilityReading.findUnique({
        where: {
          roomId_month_year: { roomId: contract.roomId, month, year },
        },
      }),
    ]);

    const utility = computeUtilityBreakdown(contract, utilityReading);
    const roomCharge = contract.monthlyRent;
    const subtotal = roomCharge + utility.electricCharge + utility.waterCharge;

    return res.json({
      success: true,
      data: {
        contract,
        month,
        year,
        alreadyExists: Boolean(existingInvoice),
        existingInvoice: existingInvoice || null,
        suggestedInvoiceCode: generateInvoiceCode(year, month, contract.id),
        suggestedDueDate: getDefaultDueDate(month, year)
          .toISOString()
          .slice(0, 10),
        roomCharge,
        ...utility,
        subtotal,
      },
    });
  } catch (err) {
    return next(err);
  }
};

// GET /api/invoices/:id
const getInvoiceById = async (req, res, next) => {
  try {
    const ownerId = getOwnerId(req);
    await syncOverdueInvoices(ownerId);

    const id = parsePositiveInt(req.params.id);
    if (!id) {
      throw createHttpError(400, 'ID hóa đơn không hợp lệ');
    }

    const invoice = await prisma.invoice.findFirst({
      where: {
        id,
        room: { property: { ownerId } },
      },
      include: INVOICE_INCLUDE,
    });

    if (!invoice) {
      throw createHttpError(404, 'Không tìm thấy hóa đơn');
    }

    const utilityReading = await prisma.utilityReading.findUnique({
      where: {
        roomId_month_year: {
          roomId: invoice.roomId,
          month: invoice.month,
          year: invoice.year,
        },
      },
    });

    return res.json({
      success: true,
      data: {
        ...formatInvoice(invoice),
        utilityReading: utilityReading || null,
      },
    });
  } catch (err) {
    return next(err);
  }
};

// POST /api/invoices
const createInvoice = async (req, res, next) => {
  try {
    const ownerId = getOwnerId(req);
    const contractId = parsePositiveInt(req.body.contractId);
    const month = parseMonth(req.body.month);
    const year = parseYear(req.body.year);

    if (!contractId) {
      throw createHttpError(400, 'Vui lòng chọn hợp đồng hợp lệ');
    }
    if (!month) {
      throw createHttpError(400, 'Tháng phải nằm trong khoảng từ 1 đến 12');
    }
    if (!year) {
      throw createHttpError(400, 'Năm không hợp lệ (2000 - 2100)');
    }

    let dueDate = getDefaultDueDate(month, year);
    if (req.body.dueDate !== undefined && req.body.dueDate !== null && req.body.dueDate !== '') {
      const parsedDue = parseDate(req.body.dueDate);
      if (!parsedDue) {
        throw createHttpError(400, 'Hạn thanh toán không hợp lệ');
      }
      dueDate = parsedDue;
    }

    const contract = await prisma.contract.findFirst({
      where: {
        id: contractId,
        room: { property: { ownerId } },
      },
      include: {
        room: { select: { id: true, roomNumber: true } },
      },
    });

    if (!contract) {
      throw createHttpError(404, 'Không tìm thấy hợp đồng');
    }

    const existing = await prisma.invoice.findUnique({
      where: {
        contractId_month_year: { contractId, month, year },
      },
      select: { id: true },
    });

    if (existing) {
      throw createHttpError(
        409,
        `Hợp đồng này đã có hóa đơn cho tháng ${String(month).padStart(2, '0')}/${year}`
      );
    }

    const utilityReading = await prisma.utilityReading.findUnique({
      where: {
        roomId_month_year: { roomId: contract.roomId, month, year },
      },
    });

    const utility = computeUtilityBreakdown(contract, utilityReading);

    const roomCharge =
      req.body.roomCharge !== undefined && req.body.roomCharge !== ''
        ? parseNonNegativeInt(req.body.roomCharge)
        : contract.monthlyRent;
    if (roomCharge === null) {
      throw createHttpError(400, 'Tiền phòng phải là số nguyên không âm');
    }

    const electricCharge =
      req.body.electricCharge !== undefined && req.body.electricCharge !== ''
        ? parseNonNegativeInt(req.body.electricCharge)
        : utility.electricCharge;
    if (electricCharge === null) {
      throw createHttpError(400, 'Tiền điện phải là số nguyên không âm');
    }

    const waterCharge =
      req.body.waterCharge !== undefined && req.body.waterCharge !== ''
        ? parseNonNegativeInt(req.body.waterCharge)
        : utility.waterCharge;
    if (waterCharge === null) {
      throw createHttpError(400, 'Tiền nước phải là số nguyên không âm');
    }

    const parsedItems = parseInvoiceItems(req.body.items);
    let extraFee = 0;
    if (parsedItems.provided && parsedItems.items.length > 0) {
      extraFee = parsedItems.itemsTotal;
    } else if (
      req.body.extraFee !== undefined &&
      req.body.extraFee !== null &&
      req.body.extraFee !== ''
    ) {
      const parsedExtra = parseNonNegativeInt(req.body.extraFee);
      if (parsedExtra === null) {
        throw createHttpError(
          400,
          'Phí phát sinh phải là số nguyên không âm'
        );
      }
      extraFee = parsedExtra;
    }

    const totalAmount = roomCharge + electricCharge + waterCharge + extraFee;
    const status = resolveInvoiceStatus({
      totalAmount,
      paidAmount: 0,
      dueDate,
    });

    const invoiceCode =
      normalizeOptionalString(req.body.invoiceCode) ||
      generateInvoiceCode(year, month, contract.id);

    const created = await prisma.invoice.create({
      data: {
        invoiceCode,
        contractId: contract.id,
        roomId: contract.roomId,
        month,
        year,
        roomCharge,
        electricCharge,
        waterCharge,
        extraFee,
        totalAmount,
        dueDate,
        status,
        items:
          parsedItems.items.length > 0
            ? { create: parsedItems.items }
            : undefined,
      },
      include: INVOICE_INCLUDE,
    });

    return res.status(201).json({
      success: true,
      message: 'Tạo hóa đơn thành công',
      data: formatInvoice(created),
    });
  } catch (err) {
    return next(err);
  }
};

// POST /api/invoices/generate-monthly
const generateMonthlyInvoices = async (req, res, next) => {
  try {
    const ownerId = getOwnerId(req);
    const month = parseMonth(req.body.month);
    const year = parseYear(req.body.year);

    if (!month) {
      throw createHttpError(400, 'Tháng phải nằm trong khoảng từ 1 đến 12');
    }
    if (!year) {
      throw createHttpError(400, 'Năm không hợp lệ (2000 - 2100)');
    }

    let dueDate = getDefaultDueDate(month, year);
    if (req.body.dueDate !== undefined && req.body.dueDate !== null && req.body.dueDate !== '') {
      const parsedDue = parseDate(req.body.dueDate);
      if (!parsedDue) {
        throw createHttpError(400, 'Hạn thanh toán không hợp lệ');
      }
      dueDate = parsedDue;
    }

    const contractWhere = {
      status: 'ACTIVE',
      room: { property: { ownerId } },
    };

    if (req.body.propertyId) {
      const propertyId = parsePositiveInt(req.body.propertyId);
      if (!propertyId) {
        throw createHttpError(400, 'propertyId không hợp lệ');
      }
      contractWhere.room.propertyId = propertyId;
    }

    const activeContracts = await prisma.contract.findMany({
      where: contractWhere,
      include: {
        room: { select: { id: true, roomNumber: true } },
        tenant: { select: { id: true, fullName: true } },
      },
    });

    if (activeContracts.length === 0) {
      throw createHttpError(
        400,
        'Không có hợp đồng nào đang hiệu lực để lập hóa đơn'
      );
    }

    const contractIds = activeContracts.map((c) => c.id);
    const roomIds = [...new Set(activeContracts.map((c) => c.roomId))];

    const [existingInvoices, readings] = await Promise.all([
      prisma.invoice.findMany({
        where: {
          contractId: { in: contractIds },
          month,
          year,
        },
        select: { contractId: true },
      }),
      prisma.utilityReading.findMany({
        where: {
          roomId: { in: roomIds },
          month,
          year,
        },
      }),
    ]);

    const existingSet = new Set(existingInvoices.map((inv) => inv.contractId));
    const readingMap = new Map(readings.map((r) => [r.roomId, r]));

    const toCreate = [];
    const skipped = [];

    for (const contract of activeContracts) {
      if (existingSet.has(contract.id)) {
        skipped.push({
          contractId: contract.id,
          roomNumber: contract.room.roomNumber,
          tenantName: contract.tenant.fullName,
          reason: 'Đã có hóa đơn trong kỳ này',
        });
        continue;
      }

      const reading = readingMap.get(contract.roomId) || null;
      const utility = computeUtilityBreakdown(contract, reading);
      const roomCharge = contract.monthlyRent;
      const totalAmount =
        roomCharge + utility.electricCharge + utility.waterCharge;

      toCreate.push({
        invoiceCode: generateInvoiceCode(year, month, contract.id),
        contractId: contract.id,
        roomId: contract.roomId,
        month,
        year,
        roomCharge,
        electricCharge: utility.electricCharge,
        waterCharge: utility.waterCharge,
        extraFee: 0,
        totalAmount,
        dueDate,
        status: resolveInvoiceStatus({
          totalAmount,
          paidAmount: 0,
          dueDate,
        }),
      });
    }

    let created = [];
    if (toCreate.length > 0) {
      created = await prisma.$transaction(
        toCreate.map((data) =>
          prisma.invoice.create({
            data,
            include: INVOICE_INCLUDE,
          })
        )
      );
    }

    return res.status(201).json({
      success: true,
      message:
        created.length > 0
          ? `Đã tạo ${created.length} hóa đơn${skipped.length > 0 ? `, bỏ qua ${skipped.length} hợp đồng đã có hóa đơn` : ''}.`
          : 'Tất cả hợp đồng đang hiệu lực đều đã có hóa đơn trong kỳ này.',
      data: {
        createdCount: created.length,
        skippedCount: skipped.length,
        created: created.map(formatInvoice),
        skipped,
      },
    });
  } catch (err) {
    return next(err);
  }
};

// PUT /api/invoices/:id
const updateInvoice = async (req, res, next) => {
  try {
    const ownerId = getOwnerId(req);
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      throw createHttpError(400, 'ID hóa đơn không hợp lệ');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.invoice.findFirst({
        where: {
          id,
          room: { property: { ownerId } },
        },
        include: {
          payments: true,
          items: true,
        },
      });

      if (!existing) {
        throw createHttpError(404, 'Không tìm thấy hóa đơn');
      }

      const roomCharge =
        req.body.roomCharge !== undefined && req.body.roomCharge !== ''
          ? parseNonNegativeInt(req.body.roomCharge)
          : existing.roomCharge;
      if (roomCharge === null) {
        throw createHttpError(400, 'Tiền phòng phải là số nguyên không âm');
      }

      const electricCharge =
        req.body.electricCharge !== undefined && req.body.electricCharge !== ''
          ? parseNonNegativeInt(req.body.electricCharge)
          : existing.electricCharge;
      if (electricCharge === null) {
        throw createHttpError(400, 'Tiền điện phải là số nguyên không âm');
      }

      const waterCharge =
        req.body.waterCharge !== undefined && req.body.waterCharge !== ''
          ? parseNonNegativeInt(req.body.waterCharge)
          : existing.waterCharge;
      if (waterCharge === null) {
        throw createHttpError(400, 'Tiền nước phải là số nguyên không âm');
      }

      let dueDate = existing.dueDate;
      if (req.body.dueDate !== undefined && req.body.dueDate !== null && req.body.dueDate !== '') {
        const parsedDue = parseDate(req.body.dueDate);
        if (!parsedDue) {
          throw createHttpError(400, 'Hạn thanh toán không hợp lệ');
        }
        dueDate = parsedDue;
      }

      const parsedItems = parseInvoiceItems(req.body.items);
      let extraFee = existing.extraFee;

      if (parsedItems.provided) {
        if (parsedItems.items.length > 0) {
          extraFee = parsedItems.itemsTotal;
        } else if (
          req.body.extraFee !== undefined &&
          req.body.extraFee !== null &&
          req.body.extraFee !== ''
        ) {
          const parsedExtra = parseNonNegativeInt(req.body.extraFee);
          if (parsedExtra === null) {
            throw createHttpError(
              400,
              'Phí phát sinh phải là số nguyên không âm'
            );
          }
          extraFee = parsedExtra;
        } else {
          extraFee = 0;
        }

        await tx.invoiceItem.deleteMany({ where: { invoiceId: existing.id } });
        if (parsedItems.items.length > 0) {
          await tx.invoiceItem.createMany({
            data: parsedItems.items.map((item) => ({
              ...item,
              invoiceId: existing.id,
            })),
          });
        }
      } else if (
        req.body.extraFee !== undefined &&
        req.body.extraFee !== null &&
        req.body.extraFee !== ''
      ) {
        const parsedExtra = parseNonNegativeInt(req.body.extraFee);
        if (parsedExtra === null) {
          throw createHttpError(
            400,
            'Phí phát sinh phải là số nguyên không âm'
          );
        }
        extraFee = parsedExtra;
      }

      const totalAmount = roomCharge + electricCharge + waterCharge + extraFee;
      const paidAmount = existing.payments.reduce(
        (sum, p) => sum + Number(p.amount || 0),
        0
      );

      if (totalAmount < paidAmount) {
        throw createHttpError(
          400,
          `Tổng tiền hóa đơn (${totalAmount.toLocaleString('vi-VN')} đ) không được nhỏ hơn số tiền đã thu (${paidAmount.toLocaleString('vi-VN')} đ)`
        );
      }

      const status = resolveInvoiceStatus({
        totalAmount,
        paidAmount,
        dueDate,
      });

      return tx.invoice.update({
        where: { id: existing.id },
        data: {
          roomCharge,
          electricCharge,
          waterCharge,
          extraFee,
          totalAmount,
          dueDate,
          status,
        },
        include: INVOICE_INCLUDE,
      });
    });

    return res.json({
      success: true,
      message: 'Cập nhật hóa đơn thành công',
      data: formatInvoice(updated),
    });
  } catch (err) {
    return next(err);
  }
};

// DELETE /api/invoices/:id
const deleteInvoice = async (req, res, next) => {
  try {
    const ownerId = getOwnerId(req);
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      throw createHttpError(400, 'ID hóa đơn không hợp lệ');
    }

    const existing = await prisma.invoice.findFirst({
      where: {
        id,
        room: { property: { ownerId } },
      },
      include: {
        _count: { select: { payments: true } },
      },
    });

    if (!existing) {
      throw createHttpError(404, 'Không tìm thấy hóa đơn');
    }

    if (existing._count.payments > 0) {
      throw createHttpError(
        400,
        'Không thể xóa hóa đơn đã có lịch sử thanh toán. Vui lòng xóa giao dịch thanh toán trước.'
      );
    }

    await prisma.invoice.delete({ where: { id: existing.id } });

    return res.json({
      success: true,
      message: 'Đã xóa hóa đơn thành công',
    });
  } catch (err) {
    return next(err);
  }
};

// POST /api/invoices/:id/payments
const addPayment = async (req, res, next) => {
  try {
    const ownerId = getOwnerId(req);
    const invoiceId = parsePositiveInt(req.params.id);
    if (!invoiceId) {
      throw createHttpError(400, 'ID hóa đơn không hợp lệ');
    }

    const amount = parsePositiveInt(req.body.amount);
    if (!amount) {
      throw createHttpError(400, 'Số tiền thanh toán phải là số nguyên dương');
    }

    const method = req.body.method || 'BANK_TRANSFER';
    if (!VALID_PAYMENT_METHODS.includes(method)) {
      throw createHttpError(
        400,
        'Phương thức thanh toán không hợp lệ (CASH hoặc BANK_TRANSFER)'
      );
    }

    let paidAt = new Date();
    if (req.body.paidAt !== undefined && req.body.paidAt !== null && req.body.paidAt !== '') {
      const parsedPaidAt = parseDate(req.body.paidAt);
      if (!parsedPaidAt) {
        throw createHttpError(400, 'Ngày thanh toán không hợp lệ');
      }
      paidAt = parsedPaidAt;
    }

    const note = normalizeOptionalString(req.body.note);

    const result = await prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findFirst({
        where: {
          id: invoiceId,
          room: { property: { ownerId } },
        },
        include: { payments: true },
      });

      if (!invoice) {
        throw createHttpError(404, 'Không tìm thấy hóa đơn');
      }

      const paidAmount = invoice.payments.reduce(
        (sum, p) => sum + Number(p.amount || 0),
        0
      );
      const remainingAmount = invoice.totalAmount - paidAmount;

      if (remainingAmount <= 0) {
        throw createHttpError(400, 'Hóa đơn này đã được thanh toán đủ');
      }

      if (amount > remainingAmount) {
        throw createHttpError(
          400,
          `Số tiền thanh toán vượt quá số tiền còn lại (${remainingAmount.toLocaleString('vi-VN')} đ)`
        );
      }

      const payment = await tx.payment.create({
        data: {
          invoiceId: invoice.id,
          amount,
          method,
          paidAt,
          note,
        },
      });

      const newPaidAmount = paidAmount + amount;
      const newStatus = resolveInvoiceStatus({
        totalAmount: invoice.totalAmount,
        paidAmount: newPaidAmount,
        dueDate: invoice.dueDate,
      });

      const updatedInvoice = await tx.invoice.update({
        where: { id: invoice.id },
        data: { status: newStatus },
        include: INVOICE_INCLUDE,
      });

      return { payment, invoice: formatInvoice(updatedInvoice) };
    });

    return res.status(201).json({
      success: true,
      message:
        result.invoice.status === 'PAID'
          ? 'Đã ghi nhận thanh toán. Hóa đơn đã thanh toán đủ.'
          : 'Đã ghi nhận thanh toán một phần.',
      data: result.invoice,
      payment: result.payment,
    });
  } catch (err) {
    return next(err);
  }
};

// DELETE /api/invoices/:id/payments/:paymentId
const deletePayment = async (req, res, next) => {
  try {
    const ownerId = getOwnerId(req);
    const invoiceId = parsePositiveInt(req.params.id);
    const paymentId = parsePositiveInt(req.params.paymentId);

    if (!invoiceId || !paymentId) {
      throw createHttpError(400, 'ID hóa đơn hoặc giao dịch không hợp lệ');
    }

    const updatedInvoice = await prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findFirst({
        where: {
          id: invoiceId,
          room: { property: { ownerId } },
        },
        include: { payments: true },
      });

      if (!invoice) {
        throw createHttpError(404, 'Không tìm thấy hóa đơn');
      }

      const targetPayment = invoice.payments.find((p) => p.id === paymentId);
      if (!targetPayment) {
        throw createHttpError(404, 'Không tìm thấy giao dịch thanh toán');
      }

      await tx.payment.delete({ where: { id: paymentId } });

      const remainingPaid = invoice.payments
        .filter((p) => p.id !== paymentId)
        .reduce((sum, p) => sum + Number(p.amount || 0), 0);

      const newStatus = resolveInvoiceStatus({
        totalAmount: invoice.totalAmount,
        paidAmount: remainingPaid,
        dueDate: invoice.dueDate,
      });

      return tx.invoice.update({
        where: { id: invoice.id },
        data: { status: newStatus },
        include: INVOICE_INCLUDE,
      });
    });

    return res.json({
      success: true,
      message: 'Đã xóa giao dịch thanh toán',
      data: formatInvoice(updatedInvoice),
    });
  } catch (err) {
    return next(err);
  }
};
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST /api/invoices/:id/send-reminder
const sendInvoiceReminder = async (req, res, next) => {
  try {
    const ownerId = getOwnerId(req);
    await syncOverdueInvoices(ownerId);

    const id = parsePositiveInt(req.params.id);
    if (!id) {
      throw createHttpError(400, 'ID hóa đơn không hợp lệ');
    }

    const invoice = await prisma.invoice.findFirst({
      where: {
        id,
        room: { property: { ownerId } },
      },
      include: INVOICE_INCLUDE,
    });

    if (!invoice) {
      throw createHttpError(404, 'Không tìm thấy hóa đơn');
    }

    const recipientEmail =
      normalizeOptionalString(req.body?.email) ||
      normalizeOptionalString(invoice.contract?.tenant?.email);

    if (!recipientEmail) {
      throw createHttpError(
        400,
        'Người thuê chưa có email. Vui lòng nhập email người nhận.'
      );
    }

    if (!EMAIL_REGEX.test(recipientEmail)) {
      throw createHttpError(400, 'Địa chỉ email người nhận không hợp lệ');
    }

    const customMessage = normalizeOptionalString(req.body?.message);
    if (customMessage && customMessage.length > 2000) {
      throw createHttpError(400, 'Lời nhắn tối đa 2.000 ký tự');
    }

    let landlordName = normalizeOptionalString(req.user?.fullName);
    if (!landlordName) {
      const landlord = await prisma.user.findUnique({
        where: { id: ownerId },
        select: { fullName: true },
      });
      landlordName = landlord?.fullName || null;
    }

    const formatted = formatInvoice(invoice);
    const result = await sendInvoiceReminderEmail({
      invoice: formatted,
      paidAmount: formatted.paidAmount,
      remainingAmount: formatted.remainingAmount,
      recipientEmail,
      customMessage,
      landlordName,
    });

    return res.json({
      success: true,
      message:
        result.mode === 'ethereal'
          ? 'Đã gửi email nhắc thanh toán (chế độ test Ethereal).'
          : 'Đã gửi email nhắc thanh toán thành công.',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
};

// GET /api/invoices/:id/pdf
const exportInvoicePdf = async (req, res, next) => {
  try {
    const ownerId = getOwnerId(req);
    await syncOverdueInvoices(ownerId);

    const id = parsePositiveInt(req.params.id);
    if (!id) {
      throw createHttpError(400, 'ID hóa đơn không hợp lệ');
    }

    const invoice = await prisma.invoice.findFirst({
      where: {
        id,
        room: { property: { ownerId } },
      },
      include: INVOICE_INCLUDE,
    });

    if (!invoice) {
      throw createHttpError(404, 'Không tìm thấy hóa đơn');
    }

    const utilityReading = await prisma.utilityReading.findUnique({
      where: {
        roomId_month_year: {
          roomId: invoice.roomId,
          month: invoice.month,
          year: invoice.year,
        },
      },
    });

    const formatted = formatInvoice(invoice);
    const pdfBuffer = await generateInvoicePdfBuffer({
      invoice: formatted,
      paidAmount: formatted.paidAmount,
      remainingAmount: formatted.remainingAmount,
      utilityReading: utilityReading || null,
    });

    const safeCode = String(
      invoice.invoiceCode || `invoice-${invoice.id}`
    ).replace(/[^a-zA-Z0-9_-]/g, '_');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeCode}.pdf"`
    );
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.status(200).send(pdfBuffer);
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  getInvoices,
  previewInvoice,
  getInvoiceById,
  createInvoice,
  generateMonthlyInvoices,
  updateInvoice,
  deleteInvoice,
  addPayment,
  deletePayment,
  sendInvoiceReminder,
  exportInvoicePdf,
};
