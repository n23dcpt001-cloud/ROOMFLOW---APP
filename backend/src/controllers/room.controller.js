const prisma = require('../config/prisma');
const {
  parsePositiveInt,
  parseNonNegativeInt,
  normalizeOptionalString,
  VALID_ROOM_STATUSES,
} = require('../utils/validators');

const getRooms = async (req, res, next) => {
  try {
    const { propertyId, status, search } = req.query;

    const where = {
      property: { ownerId: req.user.userId },
    };

    if (propertyId !== undefined && propertyId !== '') {
      const parsedPropertyId = parsePositiveInt(propertyId);
      if (!parsedPropertyId) {
        return res.status(400).json({ success: false, message: 'propertyId không hợp lệ' });
      }
      where.propertyId = parsedPropertyId;
    }

    if (status !== undefined && status !== '') {
      if (!VALID_ROOM_STATUSES.includes(status)) {
        return res.status(400).json({ success: false, message: 'Trạng thái phòng không hợp lệ' });
      }
      where.status = status;
    }

    if (search && String(search).trim()) {
      const keyword = String(search).trim();
      where.OR = [
        { roomNumber: { contains: keyword, mode: 'insensitive' } },
        { property: { name: { contains: keyword, mode: 'insensitive' } } },
      ];
    }

    const rooms = await prisma.room.findMany({
      where,
      orderBy: [{ propertyId: 'desc' }, { floor: 'asc' }, { roomNumber: 'asc' }],
      include: {
        property: {
          select: { id: true, name: true, address: true },
        },
        contracts: {
          where: { status: 'ACTIVE' },
          take: 1,
          select: {
            id: true,
            startDate: true,
            endDate: true,
            monthlyRent: true,
            tenant: {
              select: { id: true, fullName: true, phone: true },
            },
          },
        },
        _count: {
          select: { contracts: true, utilityReadings: true, invoices: true },
        },
      },
    });

    const data = rooms.map(({ contracts, ...room }) => ({
      ...room,
      activeContract: contracts[0] || null,
    }));

    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const getRoomById = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID phòng không hợp lệ' });
    }

    const room = await prisma.room.findFirst({
      where: {
        id,
        property: { ownerId: req.user.userId },
      },
      include: {
        property: {
          select: { id: true, name: true, address: true },
        },
        contracts: {
          orderBy: { createdAt: 'desc' },
          include: {
            tenant: {
              select: { id: true, fullName: true, phone: true, email: true },
            },
          },
        },
        utilityReadings: {
          orderBy: [{ year: 'desc' }, { month: 'desc' }],
          take: 12,
        },
      },
    });

    if (!room) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy phòng' });
    }

    return res.json({ success: true, data: room });
  } catch (error) {
    return next(error);
  }
};

const createRoom = async (req, res, next) => {
  try {
    const propertyId = parsePositiveInt(req.body.propertyId);
    const roomNumber = typeof req.body.roomNumber === 'string' ? req.body.roomNumber.trim() : '';
    const basePrice = parseNonNegativeInt(req.body.basePrice);
    const floor = req.body.floor === undefined || req.body.floor === ''
      ? 1
      : parseNonNegativeInt(req.body.floor);
    const status = req.body.status || 'AVAILABLE';
    const description = normalizeOptionalString(req.body.description);

    let area = null;
    if (req.body.area !== undefined && req.body.area !== null && req.body.area !== '') {
      const parsedArea = Number(req.body.area);
      if (!Number.isFinite(parsedArea) || parsedArea <= 0) {
        return res.status(400).json({ success: false, message: 'Diện tích phải là số lớn hơn 0' });
      }
      area = parsedArea;
    }

    if (!propertyId || !roomNumber || basePrice === null) {
      return res.status(400).json({
        success: false,
        message: 'Khu trọ, số phòng và giá cơ bản (số nguyên không âm) là bắt buộc',
      });
    }

    if (floor === null) {
      return res.status(400).json({ success: false, message: 'Tầng phải là số nguyên không âm' });
    }

    if (!VALID_ROOM_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: 'Trạng thái phòng không hợp lệ' });
    }

    const property = await prisma.property.findFirst({
      where: { id: propertyId, ownerId: req.user.userId },
    });
    if (!property) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy khu trọ của bạn' });
    }

    const room = await prisma.room.create({
      data: {
        propertyId,
        roomNumber,
        floor,
        area,
        basePrice,
        status,
        description,
      },
      include: {
        property: { select: { id: true, name: true, address: true } },
      },
    });

    return res.status(201).json({
      success: true,
      message: 'Tạo phòng thành công',
      data: room,
    });
  } catch (error) {
    return next(error);
  }
};

const updateRoom = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID phòng không hợp lệ' });
    }

    const existing = await prisma.room.findFirst({
      where: {
        id,
        property: { ownerId: req.user.userId },
      },
    });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy phòng' });
    }

    const data = {};

    if ('propertyId' in req.body) {
      const propertyId = parsePositiveInt(req.body.propertyId);
      if (!propertyId) {
        return res.status(400).json({ success: false, message: 'propertyId không hợp lệ' });
      }
      const targetProperty = await prisma.property.findFirst({
        where: { id: propertyId, ownerId: req.user.userId },
      });
      if (!targetProperty) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy khu trọ đích' });
      }
      data.propertyId = propertyId;
    }

    if ('roomNumber' in req.body) {
      const roomNumber = typeof req.body.roomNumber === 'string' ? req.body.roomNumber.trim() : '';
      if (!roomNumber) {
        return res.status(400).json({ success: false, message: 'Số phòng không được để trống' });
      }
      data.roomNumber = roomNumber;
    }

    if ('floor' in req.body) {
      const floor = parseNonNegativeInt(req.body.floor);
      if (floor === null) {
        return res.status(400).json({ success: false, message: 'Tầng phải là số nguyên không âm' });
      }
      data.floor = floor;
    }

    if ('area' in req.body) {
      if (req.body.area === '' || req.body.area === null) {
        data.area = null;
      } else {
        const parsedArea = Number(req.body.area);
        if (!Number.isFinite(parsedArea) || parsedArea <= 0) {
          return res.status(400).json({ success: false, message: 'Diện tích phải là số lớn hơn 0' });
        }
        data.area = parsedArea;
      }
    }

    if ('basePrice' in req.body) {
      const basePrice = parseNonNegativeInt(req.body.basePrice);
      if (basePrice === null) {
        return res.status(400).json({ success: false, message: 'Giá cơ bản phải là số nguyên không âm' });
      }
      data.basePrice = basePrice;
    }

    if ('status' in req.body) {
      if (!VALID_ROOM_STATUSES.includes(req.body.status)) {
        return res.status(400).json({ success: false, message: 'Trạng thái phòng không hợp lệ' });
      }
      data.status = req.body.status;
    }

    if ('description' in req.body) {
      data.description = normalizeOptionalString(req.body.description);
    }

    if (Object.keys(data).length === 0) {
      return res.status(400).json({ success: false, message: 'Không có dữ liệu nào để cập nhật' });
    }

    const room = await prisma.room.update({
      where: { id },
      data,
      include: {
        property: { select: { id: true, name: true, address: true } },
      },
    });

    return res.json({
      success: true,
      message: 'Cập nhật phòng thành công',
      data: room,
    });
  } catch (error) {
    return next(error);
  }
};

const deleteRoom = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID phòng không hợp lệ' });
    }

    const existing = await prisma.room.findFirst({
      where: {
        id,
        property: { ownerId: req.user.userId },
      },
      include: {
        _count: {
          select: { contracts: true, invoices: true },
        },
      },
    });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy phòng' });
    }

    if (existing._count.contracts > 0 || existing._count.invoices > 0) {
      return res.status(409).json({
        success: false,
        message: 'Không thể xóa phòng đang có hợp đồng hoặc hóa đơn liên quan',
      });
    }

    await prisma.room.delete({ where: { id } });

    return res.json({
      success: true,
      message: 'Xóa phòng thành công',
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getRooms,
  getRoomById,
  createRoom,
  updateRoom,
  deleteRoom,
};
