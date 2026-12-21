const prisma = require('../config/prisma');
const {
  parsePositiveInt,
  parseMonth,
  parseYear,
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

const buildRecentMonths = (endMonth, endYear, count = 6) => {
  const result = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(endYear, endMonth - 1 - i, 1));
    const m = d.getUTCMonth() + 1;
    const y = d.getUTCFullYear();
    result.push({
      month: m,
      year: y,
      label: `${String(m).padStart(2, '0')}/${y}`,
    });
  }
  return result;
};

const sumPayments = (payments) =>
  (payments || []).reduce((sum, p) => sum + Number(p.amount || 0), 0);

// GET /api/dashboard?month=&year=&propertyId=
const getDashboardSummary = async (req, res, next) => {
  try {
    const ownerId = getOwnerId(req);
    const now = new Date();

    const month = req.query.month
      ? parseMonth(req.query.month)
      : now.getMonth() + 1;
    const year = req.query.year
      ? parseYear(req.query.year)
      : now.getFullYear();

    if (!month) {
      throw createHttpError(400, 'Tháng không hợp lệ (1 - 12)');
    }
    if (!year) {
      throw createHttpError(400, 'Năm không hợp lệ (2000 - 2100)');
    }

    let propertyId = null;
    if (req.query.propertyId) {
      propertyId = parsePositiveInt(req.query.propertyId);
      if (!propertyId) {
        throw createHttpError(400, 'propertyId không hợp lệ');
      }
    }

    const todayUtcMs = getTodayUtcStart();
    const todayUtc = new Date(todayUtcMs);
    const in30Days = new Date(todayUtcMs + 30 * 24 * 60 * 60 * 1000);

    // Đồng bộ trạng thái quá hạn trước khi thống kê
    await prisma.invoice.updateMany({
      where: {
        status: 'UNPAID',
        dueDate: { lt: todayUtc },
        room: { property: { ownerId } },
      },
      data: { status: 'OVERDUE' },
    });

    const roomWhere = {
      property: { ownerId },
      ...(propertyId ? { propertyId } : {}),
    };

    const tenantWhere = propertyId
      ? {
          ownerId,
          contracts: {
            some: {
              status: 'ACTIVE',
              room: { propertyId },
            },
          },
        }
      : { ownerId };

    const recentMonths = buildRecentMonths(month, year, 6);
    const periodStart = new Date(Date.UTC(year, month - 1, 1));
    const nextPeriodStart = new Date(Date.UTC(year, month, 1));

    const [
      totalProperties,
      roomStatusGroups,
      totalTenants,
      activeContracts,
      periodInvoices,
      openInvoicesAllTime,
      collectedThisMonthAgg,
      chartInvoices,
      expiringContracts,
      recentInvoices,
      recentPayments,
    ] = await Promise.all([
      prisma.property.count({ where: { ownerId } }),
      prisma.room.groupBy({
        by: ['status'],
        where: roomWhere,
        _count: { _all: true },
      }),
      prisma.tenant.count({ where: tenantWhere }),
      prisma.contract.count({
        where: {
          status: 'ACTIVE',
          room: roomWhere,
        },
      }),
      prisma.invoice.findMany({
        where: {
          month,
          year,
          room: roomWhere,
        },
        select: {
          totalAmount: true,
          status: true,
          payments: { select: { amount: true } },
        },
      }),
      prisma.invoice.findMany({
        where: {
          status: { in: ['UNPAID', 'OVERDUE'] },
          room: roomWhere,
        },
        select: {
          totalAmount: true,
          status: true,
          payments: { select: { amount: true } },
        },
      }),
      prisma.payment.aggregate({
        where: {
          paidAt: { gte: periodStart, lt: nextPeriodStart },
          invoice: { room: roomWhere },
        },
        _sum: { amount: true },
      }),
      prisma.invoice.findMany({
        where: {
          room: roomWhere,
          OR: recentMonths.map((m) => ({ month: m.month, year: m.year })),
        },
        select: {
          month: true,
          year: true,
          totalAmount: true,
          payments: { select: { amount: true } },
        },
      }),
      prisma.contract.findMany({
        where: {
          status: 'ACTIVE',
          endDate: { gte: todayUtc, lte: in30Days },
          room: roomWhere,
        },
        orderBy: { endDate: 'asc' },
        take: 5,
        select: {
          id: true,
          endDate: true,
          monthlyRent: true,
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
      }),
      prisma.invoice.findMany({
        where: { room: roomWhere },
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: {
          room: {
            select: {
              id: true,
              roomNumber: true,
              property: { select: { id: true, name: true } },
            },
          },
          contract: {
            select: {
              id: true,
              tenant: { select: { id: true, fullName: true } },
            },
          },
          payments: { select: { amount: true } },
        },
      }),
      prisma.payment.findMany({
        where: { invoice: { room: roomWhere } },
        orderBy: { paidAt: 'desc' },
        take: 5,
        include: {
          invoice: {
            select: {
              id: true,
              invoiceCode: true,
              month: true,
              year: true,
              room: { select: { roomNumber: true } },
              contract: {
                select: { tenant: { select: { fullName: true } } },
              },
            },
          },
        },
      }),
    ]);

    const statusCounts = {
      AVAILABLE: 0,
      OCCUPIED: 0,
      MAINTENANCE: 0,
    };
    for (const group of roomStatusGroups) {
      statusCounts[group.status] = group._count._all;
    }

    const totalRooms =
      statusCounts.AVAILABLE + statusCounts.OCCUPIED + statusCounts.MAINTENANCE;
    const occupancyRate =
      totalRooms > 0
        ? Number(((statusCounts.OCCUPIED / totalRooms) * 100).toFixed(1))
        : 0;

    const periodStats = periodInvoices.reduce(
      (acc, inv) => {
        const paid = sumPayments(inv.payments);
        acc.invoicedAmount += inv.totalAmount;
        acc.paidForPeriod += paid;
        acc.outstandingAmount += Math.max(0, inv.totalAmount - paid);
        acc.totalInvoicesCount += 1;
        if (inv.status === 'PAID') acc.paidInvoicesCount += 1;
        else if (inv.status === 'OVERDUE') acc.overdueInvoicesCount += 1;
        else acc.unpaidInvoicesCount += 1;
        return acc;
      },
      {
        invoicedAmount: 0,
        paidForPeriod: 0,
        outstandingAmount: 0,
        totalInvoicesCount: 0,
        paidInvoicesCount: 0,
        unpaidInvoicesCount: 0,
        overdueInvoicesCount: 0,
      }
    );

    const allTimeDebt = openInvoicesAllTime.reduce(
      (acc, inv) => {
        const paid = sumPayments(inv.payments);
        acc.totalDebtAllTime += Math.max(0, inv.totalAmount - paid);
        if (inv.status === 'OVERDUE') acc.overdueAllTimeCount += 1;
        else acc.unpaidAllTimeCount += 1;
        return acc;
      },
      {
        totalDebtAllTime: 0,
        overdueAllTimeCount: 0,
        unpaidAllTimeCount: 0,
      }
    );

    const chartMap = new Map(
      recentMonths.map((item) => [
        `${item.year}-${item.month}`,
        { ...item, billedAmount: 0, paidAmount: 0 },
      ])
    );

    for (const inv of chartInvoices) {
      const key = `${inv.year}-${inv.month}`;
      const bucket = chartMap.get(key);
      if (bucket) {
        bucket.billedAmount += inv.totalAmount;
        bucket.paidAmount += sumPayments(inv.payments);
      }
    }

    const formattedRecentInvoices = recentInvoices.map((inv) => {
      const paidAmount = sumPayments(inv.payments);
      return {
        id: inv.id,
        invoiceCode: inv.invoiceCode,
        month: inv.month,
        year: inv.year,
        totalAmount: inv.totalAmount,
        paidAmount,
        remainingAmount: Math.max(0, inv.totalAmount - paidAmount),
        status: inv.status,
        dueDate: inv.dueDate,
        roomNumber: inv.room?.roomNumber || null,
        propertyName: inv.room?.property?.name || null,
        tenantName: inv.contract?.tenant?.fullName || null,
      };
    });

    const formattedRecentPayments = recentPayments.map((payment) => ({
      id: payment.id,
      amount: payment.amount,
      method: payment.method,
      paidAt: payment.paidAt,
      note: payment.note,
      invoiceId: payment.invoice?.id || null,
      invoiceCode: payment.invoice?.invoiceCode || null,
      month: payment.invoice?.month || null,
      year: payment.invoice?.year || null,
      roomNumber: payment.invoice?.room?.roomNumber || null,
      tenantName: payment.invoice?.contract?.tenant?.fullName || null,
    }));

    return res.json({
      success: true,
      data: {
        overview: {
          totalProperties,
          totalRooms,
          occupiedRooms: statusCounts.OCCUPIED,
          availableRooms: statusCounts.AVAILABLE,
          maintenanceRooms: statusCounts.MAINTENANCE,
          occupancyRate,
          totalTenants,
          activeContracts,
        },
        financials: {
          month,
          year,
          ...periodStats,
          collectedThisMonth: Number(collectedThisMonthAgg._sum.amount || 0),
          ...allTimeDebt,
        },
        revenueChart: Array.from(chartMap.values()),
        expiringContracts,
        recentInvoices: formattedRecentInvoices,
        recentPayments: formattedRecentPayments,
      },
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  getDashboardSummary,
};
