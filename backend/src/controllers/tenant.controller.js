const prisma = require('../config/prisma');
const {
  parsePositiveInt,
  normalizeOptionalString,
} = require('../utils/validators');

const getTenants = async (req, res, next) => {
  try {
    const search = req.query.search ? String(req.query.search).trim() : '';

    const where = { ownerId: req.user.userId };
    if (search) {
      where.OR = [
        { fullName: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { idCard: { contains: search, mode: 'insensitive' } },
      ];
    }

    const tenants = await prisma.tenant.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        contracts: {
          where: { status: 'ACTIVE' },
          take: 1,
          select: {
            id: true,
            startDate: true,
            endDate: true,
            room: {
              select: {
                id: true,
                roomNumber: true,
                property: { select: { id: true, name: true } },
              },
            },
          },
        },
        _count: {
          select: { contracts: true },
        },
      },
    });

    const data = tenants.map(({ contracts, ...tenant }) => ({
      ...tenant,
      activeContract: contracts[0] || null,
    }));

    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const getTenantById = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID người thuê không hợp lệ' });
    }

    const tenant = await prisma.tenant.findFirst({
      where: { id, ownerId: req.user.userId },
      include: {
        user: {
          select: { id: true, email: true, fullName: true, role: true },
        },
        contracts: {
          orderBy: { createdAt: 'desc' },
          include: {
            room: {
              select: {
                id: true,
                roomNumber: true,
                property: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
    });

    if (!tenant) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy người thuê' });
    }

    return res.json({ success: true, data: tenant });
  } catch (error) {
    return next(error);
  }
};

const createTenant = async (req, res, next) => {
  try {
    const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim() : '';
    const phone = typeof req.body.phone === 'string' ? req.body.phone.trim() : '';
    const email = normalizeOptionalString(req.body.email);
    const idCard = normalizeOptionalString(req.body.idCard);
    const address = normalizeOptionalString(req.body.address);

    if (!fullName || !phone) {
      return res.status(400).json({
        success: false,
        message: 'Họ tên và số điện thoại là bắt buộc',
      });
    }

    const tenant = await prisma.tenant.create({
      data: {
        fullName,
        phone,
        email,
        idCard,
        address,
        ownerId: req.user.userId,
      },
    });

    return res.status(201).json({
      success: true,
      message: 'Thêm người thuê thành công',
      data: tenant,
    });
  } catch (error) {
    return next(error);
  }
};

const updateTenant = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID người thuê không hợp lệ' });
    }

    const existing = await prisma.tenant.findFirst({
      where: { id, ownerId: req.user.userId },
    });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy người thuê' });
    }

    const data = {};

    if ('fullName' in req.body) {
      const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim() : '';
      if (!fullName) {
        return res.status(400).json({ success: false, message: 'Họ tên không được để trống' });
      }
      data.fullName = fullName;
    }

    if ('phone' in req.body) {
      const phone = typeof req.body.phone === 'string' ? req.body.phone.trim() : '';
      if (!phone) {
        return res.status(400).json({ success: false, message: 'Số điện thoại không được để trống' });
      }
      data.phone = phone;
    }

    if ('email' in req.body) data.email = normalizeOptionalString(req.body.email);
    if ('idCard' in req.body) data.idCard = normalizeOptionalString(req.body.idCard);
    if ('address' in req.body) data.address = normalizeOptionalString(req.body.address);

    if (Object.keys(data).length === 0) {
      return res.status(400).json({ success: false, message: 'Không có dữ liệu nào để cập nhật' });
    }

    const tenant = await prisma.tenant.update({
      where: { id },
      data,
    });

    return res.json({
      success: true,
      message: 'Cập nhật người thuê thành công',
      data: tenant,
    });
  } catch (error) {
    return next(error);
  }
};

const deleteTenant = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID người thuê không hợp lệ' });
    }

    const existing = await prisma.tenant.findFirst({
      where: { id, ownerId: req.user.userId },
      include: {
        _count: { select: { contracts: true } },
      },
    });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy người thuê' });
    }

    if (existing._count.contracts > 0) {
      return res.status(409).json({
        success: false,
        message: 'Không thể xóa người thuê đang có lịch sử hợp đồng',
      });
    }

    await prisma.tenant.delete({ where: { id } });

    return res.json({
      success: true,
      message: 'Xóa người thuê thành công',
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getTenants,
  getTenantById,
  createTenant,
  updateTenant,
  deleteTenant,
};
