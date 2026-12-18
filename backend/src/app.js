const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');

const authRoutes = require('./routes/auth.routes');

const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:3000',
    credentials: true,
  })
);
app.use(express.json());
app.use(cookieParser());

// Health check
app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'RoomFlow API is running' });
});

// Routes
app.use('/api/auth', authRoutes);

// Sau này TV1 và TV2 sẽ gắn thêm route tại đây:
// app.use('/api/properties', propertyRoutes);
// app.use('/api/rooms', roomRoutes);
// app.use('/api/tenants', tenantRoutes);
// app.use('/api/contracts', contractRoutes);
// app.use('/api/utilities', utilityRoutes);
// app.use('/api/invoices', invoiceRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'API endpoint không tồn tại' });
});

module.exports = app;
