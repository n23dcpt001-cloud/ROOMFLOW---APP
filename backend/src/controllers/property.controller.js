const prisma = require('../config/prisma');
const {
  parsePositiveInt,
  normalizeOptionalString,
} = require('../utils/validators');

const getProperties = async (req, res, next) => {
  try {
    const search = req.query.search ? String(req.query.search).trim() : '';

    const where = { ownerId: req.user.userId };
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { address: { contains: search, mode: 'insensitive' } },
      ];
    }

    const properties = await prisma.property.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        rooms: {
          select: { id: true, status: true },
        },
      },
    });

    const data = properties.map(({ rooms, ...property }) => ({
      ...property,
      totalRooms: rooms.length,
      availableRooms: rooms.filter((r) => r.status === 'AVAILABLE').length,
      occupiedRooms: rooms.filter((r) => r.status === 'OCCUPIED').length,
      maintenanceRooms: rooms.filter((r) => r.status === 'MAINTENANCE').length,
    }));

    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const getPropertyById = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID khu trọ không hợp lệ' });
    }

    const property = await prisma.property.findFirst({
      where: { id, ownerId: req.user.userId },
      include: {
        rooms: {
          orderBy: [{ floor: 'asc' }, { roomNumber: 'asc' }],
          include: {
            contracts: {
              where: { status: 'ACTIVE' },
              take: 1,
              select: {
                id: true,
                startDate: true,
                endDate: true,
                monthlyRent: true,
                tenant: { select: { id: true, fullName: true, phone: true } },
              },
            },
          },
        },
      },
    });

    if (!property) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy khu trọ' });
    }

    return res.json({ success: true, data: property });
  } catch (error) {
    return next(error);
  }
};

const createProperty = async (req, res, next) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const address = typeof req.body.address === 'string' ? req.body.address.trim() : '';
    const description = normalizeOptionalString(req.body.description);

    if (!name || !address) {
      return res.status(400).json({
        success: false,
        message: 'Tên khu trọ và địa chỉ là bắt buộc',
      });
    }

    const property = await prisma.property.create({
      data: {
        name,
        address,
        description,
        ownerId: req.user.userId,
      },
    });

    return res.status(201).json({
      success: true,
      message: 'Tạo khu trọ thành công',
      data: property,
    });
  } catch (error) {
    return next(error);
  }
};

const updateProperty = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID khu trọ không hợp lệ' });
    }

    const existing = await prisma.property.findFirst({
      where: { id, ownerId: req.user.userId },
    });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy khu trọ' });
    }

    const data = {};
    if ('name' in req.body) {
      const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
      if (!name) {
        return res.status(400).json({ success: false, message: 'Tên khu trọ không được để trống' });
      }
      data.name = name;
    }
    if ('address' in req.body) {
      const address = typeof req.body.address === 'string' ? req.body.address.trim() : '';
      if (!address) {
        return res.status(400).json({ success: false, message: 'Địa chỉ không được để trống' });
      }
      data.address = address;
    }
    if ('description' in req.body) {
      data.description = normalizeOptionalString(req.body.description);
    }

    if (Object.keys(data).length === 0) {
      return res.status(400).json({ success: false, message: 'Không có dữ liệu nào để cập nhật' });
    }

    const property = await prisma.property.update({
      where: { id },
      data,
    });

    return res.json({
      success: true,
      message: 'Cập nhật khu trọ thành công',
      data: property,
    });
  } catch (error) {
    return next(error);
  }
};

const deleteProperty = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID khu trọ không hợp lệ' });
    }

    const existing = await prisma.property.findFirst({
      where: { id, ownerId: req.user.userId },
    });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy khu trọ' });
    }

    const [contractCount, invoiceCount] = await Promise.all([
      prisma.contract.count({ where: { room: { propertyId: id } } }),
      prisma.invoice.count({ where: { room: { propertyId: id } } }),
    ]);

    if (contractCount > 0 || invoiceCount > 0) {
      return res.status(409).json({
        success: false,
        message: 'Không thể xóa khu trọ vì còn phòng đang có hợp đồng hoặc hóa đơn liên quan',
      });
    }

    await prisma.property.delete({ where: { id } });

    return res.json({
      success: true,
      message: 'Xóa khu trọ thành công',
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getProperties,
  getPropertyById,
  createProperty,
  updateProperty,
  deleteProperty,
};
