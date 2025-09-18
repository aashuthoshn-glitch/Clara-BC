const express = require('express');
const router = express.Router();
const Timetable = require('../models/Timetable');
const TimetableService = require('../services/timetableService');
const { authenticateToken } = require('../middleware/auth');

const timetableService = new TimetableService();

// Middleware to check if user is staff
const requireStaff = (req, res, next) => {
  if (req.user.role !== 'staff') {
    return res.status(403).json({ error: 'Access denied. Staff only.' });
  }
  next();
};

/**
 * @route POST /api/timetable/update
 * @desc Update or create teacher's timetable
 * @access Private (Staff only)
 */
router.post('/update', authenticateToken, requireStaff, async (req, res) => {
  try {
    const { schedule, officeHours, academicYear, semester } = req.body;
    const teacherId = req.user._id;

    const timetableData = {
      schedule: schedule || [],
      officeHours: officeHours || [],
      academicYear: academicYear || '2024-25',
      semester: semester || '1'
    };

    const timetable = await timetableService.updateTimetable(teacherId, timetableData);
    
    res.json({
      success: true,
      message: 'Timetable updated successfully',
      timetable: {
        id: timetable._id,
        teacherName: timetable.teacherName,
        department: timetable.department,
        lastUpdated: timetable.lastUpdated
      }
    });
  } catch (error) {
    console.error('Timetable update error:', error);
    res.status(400).json({ error: error.message });
  }
});

/**
 * @route GET /api/timetable/my-timetable
 * @desc Get current user's timetable
 * @access Private (Staff only)
 */
router.get('/my-timetable', authenticateToken, requireStaff, async (req, res) => {
  try {
    const teacherId = req.user._id;
    const { academicYear, semester } = req.query;
    
    const query = { teacherId };
    if (academicYear) query.academicYear = academicYear;
    if (semester) query.semester = semester;

    const timetable = await Timetable.findOne(query).sort({ lastUpdated: -1 });
    
    if (!timetable) {
      return res.json({
        hasTimetable: false,
        message: 'No timetable found. Please create one.',
        teacherName: req.user.name,
        department: req.user.department
      });
    }

    res.json({
      hasTimetable: true,
      timetable: {
        id: timetable._id,
        teacherName: timetable.teacherName,
        department: timetable.department,
        schedule: timetable.schedule,
        officeHours: timetable.officeHours,
        academicYear: timetable.academicYear,
        semester: timetable.semester,
        lastUpdated: timetable.lastUpdated
      }
    });
  } catch (error) {
    console.error('Get my timetable error:', error);
    res.status(500).json({ error: 'Failed to fetch timetable' });
  }
});

/**
 * @route GET /api/timetable/teacher/:teacherName
 * @desc Get teacher's timetable by name
 * @access Public
 */
router.get('/teacher/:teacherName', async (req, res) => {
  try {
    const { teacherName } = req.params;
    const { day } = req.query;

    if (day) {
      // Get schedule for specific day
      const schedule = await timetableService.getTeacherSchedule(teacherName, day);
      res.json(schedule);
    } else {
      // Get current availability
      const availability = await timetableService.getTeacherAvailability(teacherName);
      res.json(availability);
    }
  } catch (error) {
    console.error('Get teacher timetable error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * @route GET /api/timetable/department/:department
 * @desc Get all teachers in a department with timetable status
 * @access Public
 */
router.get('/department/:department', async (req, res) => {
  try {
    const { department } = req.params;
    const teachers = await timetableService.getDepartmentTeachers(department);
    res.json(teachers);
  } catch (error) {
    console.error('Get department teachers error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * @route GET /api/timetable/available
 * @desc Find available teachers at a specific time
 * @access Public
 */
router.get('/available', async (req, res) => {
  try {
    const { day, time } = req.query;
    
    if (!day || !time) {
      return res.status(400).json({ 
        error: 'Both day and time parameters are required' 
      });
    }

    const availableTeachers = await timetableService.findAvailableTeachers(day, time);
    res.json({
      day,
      time,
      availableTeachers,
      count: availableTeachers.length
    });
  } catch (error) {
    console.error('Find available teachers error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * @route GET /api/timetable/room-availability
 * @desc Get room availability for a specific time
 * @access Public
 */
router.get('/room-availability', async (req, res) => {
  try {
    const { day, time } = req.query;
    
    if (!day || !time) {
      return res.status(400).json({ 
        error: 'Both day and time parameters are required' 
      });
    }

    const roomAvailability = await timetableService.getRoomAvailability(day, time);
    res.json({
      day,
      time,
      roomAvailability,
      occupiedCount: roomAvailability.length
    });
  } catch (error) {
    console.error('Get room availability error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * @route GET /api/timetable/academic-info
 * @desc Get current academic year and semester information
 * @access Public
 */
router.get('/academic-info', (req, res) => {
  try {
    const academicInfo = timetableService.getCurrentAcademicInfo();
    res.json(academicInfo);
  } catch (error) {
    console.error('Get academic info error:', error);
    res.status(500).json({ error: 'Failed to get academic information' });
  }
});

/**
 * @route DELETE /api/timetable/delete
 * @desc Delete teacher's timetable
 * @access Private (Staff only)
 */
router.delete('/delete', authenticateToken, requireStaff, async (req, res) => {
  try {
    const teacherId = req.user._id;
    const { academicYear, semester } = req.query;
    
    const query = { teacherId };
    if (academicYear) query.academicYear = academicYear;
    if (semester) query.semester = semester;

    const result = await Timetable.deleteMany(query);
    
    if (result.deletedCount === 0) {
      return res.status(404).json({ error: 'No timetable found to delete' });
    }

    res.json({
      success: true,
      message: 'Timetable deleted successfully',
      deletedCount: result.deletedCount
    });
  } catch (error) {
    console.error('Delete timetable error:', error);
    res.status(500).json({ error: 'Failed to delete timetable' });
  }
});

module.exports = router;
