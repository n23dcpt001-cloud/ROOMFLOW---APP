const prisma = require('../config/prisma');
const {
  parsePositiveInt,
  parseNonNegativeInt,
  normalizeOptionalString,
  parseDate,
  VALID_CONTRACT_STATUSES,
} = require('../utils/validators');

const createHttpError = (statusCode, message) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const CONTRACT_INCLUDE = {
  room: {
    select: {
      id: true,
      roomNumber: true,
      floor: true,
      basePrice: true,
      status: true,
      property: {
        select: { id: true, name: true, address: true },
      },
    },
  },
  tenant: {
    select: {
      id: true,
      fullName: true,
      phone: true,
      email: true,
      idCard: true,
    },
  },
  _count: {
    select: { invoices: true },
  },
};

const getContracts = async (req, res, next) => {
  try {
    const { propertyId, roomId, tenantId, status, search } = req.query;

    const where = {
      room: {
        property: { ownerId: req.user.userId },
      },
    };

    if (propertyId !== undefined && propertyId !== '') {
      const parsedPropertyId = parsePositiveInt(propertyId);
      if (!parsedPropertyId) {
        return res.status(400).json({ success: false, message: 'propertyId không hợp lệ' });
      }
      where.room.propertyId = parsedPropertyId;
    }

    if (roomId !== undefined && roomId !== '') {
      const parsedRoomId = parsePositiveInt(roomId);
      if (!parsedRoomId) {
        return res.status(400).json({ success: false, message: 'roomId không hợp lệ' });
      }
      where.roomId = parsedRoomId;
    }

    if (tenantId !== undefined && tenantId !== '') {
      const parsedTenantId = parsePositiveInt(tenantId);
      if (!parsedTenantId) {
        return res.status(400).json({ success: false, message: 'tenantId không hợp lệ' });
      }
      where.tenantId = parsedTenantId;
    }

    if (status !== undefined && status !== '') {
      if (!VALID_CONTRACT_STATUSES.includes(status)) {
        return res.status(400).json({ success: false, message: 'Trạng thái hợp đồng không hợp lệ' });
      }
      where.status = status;
    }

    if (search && String(search).trim()) {
      const keyword = String(search).trim();
      where.OR = [
        { room: { roomNumber: { contains: keyword, mode: 'insensitive' } } },
        { room: { property: { name: { contains: keyword, mode: 'insensitive' } } } },
        { tenant: { fullName: { contains: keyword, mode: 'insensitive' } } },
        { tenant: { phone: { contains: keyword, mode: 'insensitive' } } },
      ];
    }

    const contracts = await prisma.contract.findMany({
      where,
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      include: CONTRACT_INCLUDE,
    });

    return res.json({ success: true, data: contracts });
  } catch (error) {
    return next(error);
  }
};

const getContractById = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID hợp đồng không hợp lệ' });
    }

    const contract = await prisma.contract.findFirst({
      where: {
        id,
        room: {
          property: { ownerId: req.user.userId },
        },
      },
      include: {
        ...CONTRACT_INCLUDE,
        invoices: {
          orderBy: [{ year: 'desc' }, { month: 'desc' }],
          select: {
            id: true,
            invoiceCode: true,
            month: true,
            year: true,
            totalAmount: true,
            dueDate: true,
            status: true,
            createdAt: true,
          },
        },
      },
    });

    if (!contract) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy hợp đồng' });
    }

    return res.json({ success: true, data: contract });
  } catch (error) {
    return next(error);
  }
};

const createContract = async (req, res, next) => {
  try {
    const roomId = parsePositiveInt(req.body.roomId);
    const tenantId = parsePositiveInt(req.body.tenantId);
    const startDate = parseDate(req.body.startDate);
    const endDate = parseDate(req.body.endDate);
    const monthlyRent = parseNonNegativeInt(req.body.monthlyRent);

    const deposit =
      req.body.deposit === undefined || req.body.deposit === null || req.body.deposit === ''
        ? 0
        : parseNonNegativeInt(req.body.deposit);
    const electricityPrice =
      req.body.electricityPrice === undefined ||
      req.body.electricityPrice === null ||
      req.body.electricityPrice === ''
        ? 3500
        : parseNonNegativeInt(req.body.electricityPrice);
    const waterPrice =
      req.body.waterPrice === undefined ||
      req.body.waterPrice === null ||
      req.body.waterPrice === ''
        ? 15000
        : parseNonNegativeInt(req.body.waterPrice);
    const note = normalizeOptionalString(req.body.note);

    if (!roomId || !tenantId || !startDate || !endDate || monthlyRent === null) {
      return res.status(400).json({
        success: false,
        message: 'Phòng, người thuê, ngày bắt đầu, ngày kết thúc và giá thuê tháng là bắt buộc',
      });
    }

    if (endDate <= startDate) {
      return res.status(400).json({
        success: false,
        message: 'Ngày kết thúc phải sau ngày bắt đầu',
      });
    }

    if (deposit === null || electricityPrice === null || waterPrice === null) {
      return res.status(400).json({
        success: false,
        message: 'Tiền cọc, giá điện và giá nước phải là số nguyên không âm',
      });
    }

    const [room, tenant] = await Promise.all([
      prisma.room.findFirst({
        where: { id: roomId, property: { ownerId: req.user.userId } },
      }),
      prisma.tenant.findFirst({
        where: { id: tenantId, ownerId: req.user.userId },
      }),
    ]);

    if (!room) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy phòng thuộc quyền quản lý của bạn' });
    }

    if (!tenant) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy người thuê thuộc quyền quản lý của bạn' });
    }

    if (room.status === 'MAINTENANCE') {
      return res.status(409).json({
        success: false,
        message: 'Phòng đang trong trạng thái bảo trì, không thể tạo hợp đồng mới',
      });
    }

    const contract = await prisma.$transaction(async (tx) => {
      const existingActive = await tx.contract.findFirst({
        where: { roomId, status: 'ACTIVE' },
        select: { id: true },
      });

      if (existingActive) {
        throw createHttpError(
          409,
          'Phòng này đang có hợp đồng hiệu lực. Vui lòng kết thúc hợp đồng cũ trước.'
        );
      }

      const created = await tx.contract.create({
        data: {
          roomId,
          tenantId,
          startDate,
          endDate,
          monthlyRent,
          deposit,
          electricityPrice,
          waterPrice,
          status: 'ACTIVE',
          note,
        },
        include: CONTRACT_INCLUDE,
      });

      await tx.room.update({
        where: { id: roomId },
        data: { status: 'OCCUPIED' },
      });

      return created;
    });

    return res.status(201).json({
      success: true,
      message: 'Tạo hợp đồng thành công',
      data: contract,
    });
  } catch (error) {
    return next(error);
  }
};

const updateContract = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID hợp đồng không hợp lệ' });
    }

    const existing = await prisma.contract.findFirst({
      where: {
        id,
        room: {
          property: { ownerId: req.user.userId },
        },
      },
      include: {
        room: { select: { id: true, status: true } },
      },
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy hợp đồng' });
    }

    const data = {};

    if ('startDate' in req.body) {
      const parsed = parseDate(req.body.startDate);
      if (!parsed) {
        return res.status(400).json({ success: false, message: 'Ngày bắt đầu không hợp lệ' });
      }
      data.startDate = parsed;
    }

    if ('endDate' in req.body) {
      const parsed = parseDate(req.body.endDate);
      if (!parsed) {
        return res.status(400).json({ success: false, message: 'Ngày kết thúc không hợp lệ' });
      }
      data.endDate = parsed;
    }

    const finalStartDate = data.startDate || existing.startDate;
    const finalEndDate = data.endDate || existing.endDate;
    if (finalEndDate <= finalStartDate) {
      return res.status(400).json({
        success: false,
        message: 'Ngày kết thúc phải sau ngày bắt đầu',
      });
    }

    if ('monthlyRent' in req.body) {
      const monthlyRent = parseNonNegativeInt(req.body.monthlyRent);
      if (monthlyRent === null) {
        return res.status(400).json({ success: false, message: 'Giá thuê tháng phải là số nguyên không âm' });
      }
      data.monthlyRent = monthlyRent;
    }

    if ('deposit' in req.body) {
      const deposit = parseNonNegativeInt(req.body.deposit);
      if (deposit === null) {
        return res.status(400).json({ success: false, message: 'Tiền cọc phải là số nguyên không âm' });
      }
      data.deposit = deposit;
    }

    if ('electricityPrice' in req.body) {
      const electricityPrice = parseNonNegativeInt(req.body.electricityPrice);
      if (electricityPrice === null) {
        return res.status(400).json({ success: false, message: 'Giá điện phải là số nguyên không âm' });
      }
      data.electricityPrice = electricityPrice;
    }

    if ('waterPrice' in req.body) {
      const waterPrice = parseNonNegativeInt(req.body.waterPrice);
      if (waterPrice === null) {
        return res.status(400).json({ success: false, message: 'Giá nước phải là số nguyên không âm' });
      }
      data.waterPrice = waterPrice;
    }

    if ('status' in req.body) {
      if (!VALID_CONTRACT_STATUSES.includes(req.body.status)) {
        return res.status(400).json({ success: false, message: 'Trạng thái hợp đồng không hợp lệ' });
      }
      data.status = req.body.status;
    }

    if ('note' in req.body) {
      data.note = normalizeOptionalString(req.body.note);
    }

    if (Object.keys(data).length === 0) {
      return res.status(400).json({ success: false, message: 'Không có dữ liệu nào để cập nhật' });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const nextStatus = data.status || existing.status;

      // Chuyển từ hết hạn/đã thanh lý sang đang hiệu lực
      if (existing.status !== 'ACTIVE' && nextStatus === 'ACTIVE') {
        if (existing.room.status === 'MAINTENANCE') {
          throw createHttpError(
            409,
            'Phòng đang bảo trì, không thể kích hoạt lại hợp đồng'
          );
        }

        const otherActive = await tx.contract.findFirst({
          where: {
            roomId: existing.roomId,
            status: 'ACTIVE',
            id: { not: id },
          },
          select: { id: true },
        });

        if (otherActive) {
          throw createHttpError(
            409,
            'Phòng này đang có một hợp đồng hiệu lực khác'
          );
        }

        await tx.room.update({
          where: { id: existing.roomId },
          data: { status: 'OCCUPIED' },
        });
      }

      const contract = await tx.contract.update({
        where: { id },
        data,
        include: CONTRACT_INCLUDE,
      });

      // Chuyển từ đang hiệu lực sang hết hạn/đã thanh lý
      if (existing.status === 'ACTIVE' && nextStatus !== 'ACTIVE') {
        const remainingActive = await tx.contract.count({
          where: {
            roomId: existing.roomId,
            status: 'ACTIVE',
          },
        });

        if (remainingActive === 0 && existing.room.status === 'OCCUPIED') {
          await tx.room.update({
            where: { id: existing.roomId },
            data: { status: 'AVAILABLE' },
          });
        }
      }

      return contract;
    });

    return res.json({
      success: true,
      message: 'Cập nhật hợp đồng thành công',
      data: updated,
    });
  } catch (error) {
    return next(error);
  }
};

const terminateContract = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID hợp đồng không hợp lệ' });
    }

    const existing = await prisma.contract.findFirst({
      where: {
        id,
        room: {
          property: { ownerId: req.user.userId },
        },
      },
      include: {
        room: { select: { id: true, status: true } },
      },
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy hợp đồng' });
    }

    if (existing.status !== 'ACTIVE') {
      return res.status(409).json({
        success: false,
        message: 'Chỉ có thể kết thúc hợp đồng đang hiệu lực',
      });
    }

    const nextStatus = req.body?.status === 'EXPIRED' ? 'EXPIRED' : 'TERMINATED';
    const data = { status: nextStatus };
    if (req.body && 'note' in req.body) {
      data.note = normalizeOptionalString(req.body.note);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const contract = await tx.contract.update({
        where: { id },
        data,
        include: CONTRACT_INCLUDE,
      });

      const remainingActive = await tx.contract.count({
        where: {
          roomId: existing.roomId,
          status: 'ACTIVE',
        },
      });

      if (remainingActive === 0 && existing.room.status === 'OCCUPIED') {
        await tx.room.update({
          where: { id: existing.roomId },
          data: { status: 'AVAILABLE' },
        });
      }

      return contract;
    });

    return res.json({
      success: true,
      message:
        nextStatus === 'EXPIRED'
          ? 'Đã chuyển hợp đồng sang hết hạn'
          : 'Đã thanh lý hợp đồng và trả phòng về trạng thái trống',
      data: updated,
    });
  } catch (error) {
    return next(error);
  }
};

const deleteContract = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID hợp đồng không hợp lệ' });
    }

    const existing = await prisma.contract.findFirst({
      where: {
        id,
        room: {
          property: { ownerId: req.user.userId },
        },
      },
      include: {
        room: { select: { id: true, status: true } },
        _count: { select: { invoices: true } },
      },
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy hợp đồng' });
    }

    if (existing._count.invoices > 0) {
      return res.status(409).json({
        success: false,
        message: 'Không thể xóa hợp đồng đã có hóa đơn liên quan. Vui lòng thanh lý hợp đồng thay vì xóa.',
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.contract.delete({ where: { id } });

      if (existing.status === 'ACTIVE') {
        const remainingActive = await tx.contract.count({
          where: {
            roomId: existing.roomId,
            status: 'ACTIVE',
          },
        });

        if (remainingActive === 0 && existing.room.status === 'OCCUPIED') {
          await tx.room.update({
            where: { id: existing.roomId },
            data: { status: 'AVAILABLE' },
          });
        }
      }
    });

    return res.json({
      success: true,
      message: 'Xóa hợp đồng thành công',
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getContracts,
  getContractById,
  createContract,
  updateContract,
  terminateContract,
  deleteContract,
};
