const prisma = require('../config/prisma');
const {
  parsePositiveInt,
  parseNonNegativeInt,
  parseMonth,
  parseYear,
} = require('../utils/validators');

const UTILITY_INCLUDE = {
  room: {
    select: {
      id: true,
      roomNumber: true,
      floor: true,
      status: true,
      property: {
        select: { id: true, name: true, address: true },
      },
      contracts: {
        where: { status: 'ACTIVE' },
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: {
          id: true,
          electricityPrice: true,
          waterPrice: true,
          tenant: {
            select: { id: true, fullName: true, phone: true },
          },
        },
      },
    },
  },
};

const formatReading = (reading) => {
  const { room, ...rest } = reading;
  const activeContract = room?.contracts?.[0] || null;
  const electricUsed = rest.electricNew - rest.electricOld;
  const waterUsed = rest.waterNew - rest.waterOld;
  const electricPrice = activeContract ? activeContract.electricityPrice : 3500;
  const waterPrice = activeContract ? activeContract.waterPrice : 15000;

  return {
    ...rest,
    room: room
      ? {
          id: room.id,
          roomNumber: room.roomNumber,
          floor: room.floor,
          status: room.status,
          property: room.property,
          activeContract,
        }
      : null,
    electricUsed,
    waterUsed,
    electricPrice,
    waterPrice,
    electricCost: electricUsed * electricPrice,
    waterCost: waterUsed * waterPrice,
    isDefaultPrice: !activeContract,
  };
};

const getUtilityReadings = async (req, res, next) => {
  try {
    const { propertyId, roomId, month, year, search } = req.query;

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

    if (month !== undefined && month !== '') {
      const parsedMonth = parseMonth(month);
      if (!parsedMonth) {
        return res.status(400).json({ success: false, message: 'Tháng phải từ 1 đến 12' });
      }
      where.month = parsedMonth;
    }

    if (year !== undefined && year !== '') {
      const parsedYear = parseYear(year);
      if (!parsedYear) {
        return res.status(400).json({ success: false, message: 'Năm không hợp lệ (2000-2100)' });
      }
      where.year = parsedYear;
    }

    if (search && String(search).trim()) {
      const keyword = String(search).trim();
      where.OR = [
        { room: { roomNumber: { contains: keyword, mode: 'insensitive' } } },
        { room: { property: { name: { contains: keyword, mode: 'insensitive' } } } },
      ];
    }

    const readings = await prisma.utilityReading.findMany({
      where,
      orderBy: [{ year: 'desc' }, { month: 'desc' }, { roomId: 'asc' }],
      include: UTILITY_INCLUDE,
    });

    return res.json({
      success: true,
      data: readings.map(formatReading),
    });
  } catch (error) {
    return next(error);
  }
};

const getLatestReadingByRoom = async (req, res, next) => {
  try {
    const roomId = parsePositiveInt(req.params.roomId);
    if (!roomId) {
      return res.status(400).json({ success: false, message: 'ID phòng không hợp lệ' });
    }

    const room = await prisma.room.findFirst({
      where: {
        id: roomId,
        property: { ownerId: req.user.userId },
      },
      select: {
        id: true,
        roomNumber: true,
        contracts: {
          where: { status: 'ACTIVE' },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            id: true,
            electricityPrice: true,
            waterPrice: true,
            tenant: { select: { id: true, fullName: true } },
          },
        },
      },
    });

    if (!room) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy phòng thuộc quyền quản lý của bạn' });
    }

    const where = { roomId };
    const hasMonth = req.query.month !== undefined && req.query.month !== '';
    const hasYear = req.query.year !== undefined && req.query.year !== '';

    if (hasMonth || hasYear) {
      const parsedMonth = parseMonth(req.query.month);
      const parsedYear = parseYear(req.query.year);
      if (!parsedMonth || !parsedYear) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng truyền đồng thời tháng (1-12) và năm (2000-2100) hợp lệ',
        });
      }
      where.OR = [
        { year: { lt: parsedYear } },
        { year: parsedYear, month: { lt: parsedMonth } },
      ];
    }

    const latest = await prisma.utilityReading.findFirst({
      where,
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
    });

    return res.json({
      success: true,
      data: {
        roomId: room.id,
        roomNumber: room.roomNumber,
        latestReading: latest,
        suggestedElectricOld: latest ? latest.electricNew : 0,
        suggestedWaterOld: latest ? latest.waterNew : 0,
        activeContract: room.contracts[0] || null,
      },
    });
  } catch (error) {
    return next(error);
  }
};

const getUtilityReadingById = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID bản ghi điện nước không hợp lệ' });
    }

    const reading = await prisma.utilityReading.findFirst({
      where: {
        id,
        room: {
          property: { ownerId: req.user.userId },
        },
      },
      include: UTILITY_INCLUDE,
    });

    if (!reading) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bản ghi chỉ số điện nước' });
    }

    return res.json({
      success: true,
      data: formatReading(reading),
    });
  } catch (error) {
    return next(error);
  }
};

const createUtilityReading = async (req, res, next) => {
  try {
    const roomId = parsePositiveInt(req.body.roomId);
    const month = parseMonth(req.body.month);
    const year = parseYear(req.body.year);
    const electricOld = parseNonNegativeInt(req.body.electricOld);
    const electricNew = parseNonNegativeInt(req.body.electricNew);
    const waterOld = parseNonNegativeInt(req.body.waterOld);
    const waterNew = parseNonNegativeInt(req.body.waterNew);

    if (!roomId || !month || !year) {
      return res.status(400).json({
        success: false,
        message: 'Phòng, tháng (1-12) và năm (2000-2100) là bắt buộc',
      });
    }

    if (
      electricOld === null ||
      electricNew === null ||
      waterOld === null ||
      waterNew === null
    ) {
      return res.status(400).json({
        success: false,
        message: 'Các chỉ số điện và nước phải là số nguyên không âm',
      });
    }

    if (electricNew < electricOld) {
      return res.status(400).json({
        success: false,
        message: 'Chỉ số điện mới phải lớn hơn hoặc bằng chỉ số điện cũ',
      });
    }

    if (waterNew < waterOld) {
      return res.status(400).json({
        success: false,
        message: 'Chỉ số nước mới phải lớn hơn hoặc bằng chỉ số nước cũ',
      });
    }

    const room = await prisma.room.findFirst({
      where: { id: roomId, property: { ownerId: req.user.userId } },
      select: { id: true },
    });

    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy phòng thuộc quyền quản lý của bạn',
      });
    }

    const reading = await prisma.utilityReading.create({
      data: {
        roomId,
        month,
        year,
        electricOld,
        electricNew,
        waterOld,
        waterNew,
      },
      include: UTILITY_INCLUDE,
    });

    return res.status(201).json({
      success: true,
      message: 'Ghi chỉ số điện nước thành công',
      data: formatReading(reading),
    });
  } catch (error) {
    return next(error);
  }
};

const updateUtilityReading = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID bản ghi điện nước không hợp lệ' });
    }

    const existing = await prisma.utilityReading.findFirst({
      where: {
        id,
        room: {
          property: { ownerId: req.user.userId },
        },
      },
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bản ghi chỉ số điện nước' });
    }

    const data = {};

    if ('month' in req.body) {
      const month = parseMonth(req.body.month);
      if (!month) {
        return res.status(400).json({ success: false, message: 'Tháng phải từ 1 đến 12' });
      }
      data.month = month;
    }

    if ('year' in req.body) {
      const year = parseYear(req.body.year);
      if (!year) {
        return res.status(400).json({ success: false, message: 'Năm không hợp lệ (2000-2100)' });
      }
      data.year = year;
    }

    if ('electricOld' in req.body) {
      const electricOld = parseNonNegativeInt(req.body.electricOld);
      if (electricOld === null) {
        return res.status(400).json({ success: false, message: 'Chỉ số điện cũ phải là số nguyên không âm' });
      }
      data.electricOld = electricOld;
    }

    if ('electricNew' in req.body) {
      const electricNew = parseNonNegativeInt(req.body.electricNew);
      if (electricNew === null) {
        return res.status(400).json({ success: false, message: 'Chỉ số điện mới phải là số nguyên không âm' });
      }
      data.electricNew = electricNew;
    }

    if ('waterOld' in req.body) {
      const waterOld = parseNonNegativeInt(req.body.waterOld);
      if (waterOld === null) {
        return res.status(400).json({ success: false, message: 'Chỉ số nước cũ phải là số nguyên không âm' });
      }
      data.waterOld = waterOld;
    }

    if ('waterNew' in req.body) {
      const waterNew = parseNonNegativeInt(req.body.waterNew);
      if (waterNew === null) {
        return res.status(400).json({ success: false, message: 'Chỉ số nước mới phải là số nguyên không âm' });
      }
      data.waterNew = waterNew;
    }

    if (Object.keys(data).length === 0) {
      return res.status(400).json({ success: false, message: 'Không có dữ liệu nào để cập nhật' });
    }

    const finalElectricOld = data.electricOld ?? existing.electricOld;
    const finalElectricNew = data.electricNew ?? existing.electricNew;
    const finalWaterOld = data.waterOld ?? existing.waterOld;
    const finalWaterNew = data.waterNew ?? existing.waterNew;

    if (finalElectricNew < finalElectricOld) {
      return res.status(400).json({
        success: false,
        message: 'Chỉ số điện mới phải lớn hơn hoặc bằng chỉ số điện cũ',
      });
    }

    if (finalWaterNew < finalWaterOld) {
      return res.status(400).json({
        success: false,
        message: 'Chỉ số nước mới phải lớn hơn hoặc bằng chỉ số nước cũ',
      });
    }

    const reading = await prisma.utilityReading.update({
      where: { id },
      data,
      include: UTILITY_INCLUDE,
    });

    return res.json({
      success: true,
      message: 'Cập nhật chỉ số điện nước thành công',
      data: formatReading(reading),
    });
  } catch (error) {
    return next(error);
  }
};

const deleteUtilityReading = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID bản ghi điện nước không hợp lệ' });
    }

    const existing = await prisma.utilityReading.findFirst({
      where: {
        id,
        room: {
          property: { ownerId: req.user.userId },
        },
      },
      select: { id: true },
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bản ghi chỉ số điện nước' });
    }

    await prisma.utilityReading.delete({ where: { id } });

    return res.json({
      success: true,
      message: 'Xóa bản ghi chỉ số điện nước thành công',
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getUtilityReadings,
  getLatestReadingByRoom,
  getUtilityReadingById,
  createUtilityReading,
  updateUtilityReading,
  deleteUtilityReading,
};
