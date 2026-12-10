import User from '../models/User.js';
import { ROLES } from '../config/constants.js';
import { signToken } from '../middleware/auth.js';

export async function register(req, res, next) {
  try {
    const { name, email, password, phone, location } = req.body;

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    // Public registration always creates CITIZEN role to enforce strict RBAC
    const user = await User.create({
      name,
      email: email.toLowerCase(),
      password,
      role: ROLES.CITIZEN,
      phone: phone || '',
      location: location || 'Electronic City, Bengaluru'
    });

    const token = signToken(user);
    res.status(201).json({ token, user });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: email.toLowerCase() })
      .select('+password')
      .populate('assignedWarehouse', 'name code locationName');

    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }
    if (!user.active) {
      return res.status(403).json({ message: 'Account is disabled. Contact administrator.' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const token = signToken(user);
    res.json({ token, user: user.toJSON() });
  } catch (err) {
    next(err);
  }
}

export async function getMe(req, res) {
  res.json({ user: req.user });
}

export async function updateProfile(req, res, next) {
  try {
    const { name, phone, location, currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id)
      .select('+password')
      .populate('assignedWarehouse', 'name code locationName');

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    if (name !== undefined) user.name = name.trim();
    if (phone !== undefined) user.phone = phone.trim();
    if (location !== undefined) user.location = location.trim();

    if (newPassword) {
      if (!currentPassword) {
        return res.status(400).json({ message: 'Current password is required to set a new password.' });
      }
      const matches = await user.comparePassword(currentPassword);
      if (!matches) {
        return res.status(401).json({ message: 'Current password is incorrect.' });
      }
      user.password = newPassword;
    }

    await user.save();
    res.json({ user: user.toJSON() });
  } catch (err) {
    next(err);
  }
}

export async function getAllUsers(req, res, next) {
  try {
    const users = await User.find()
      .populate('assignedWarehouse', 'name code locationName')
      .sort({ createdAt: -1 });
    res.json({ users });
  } catch (err) {
    next(err);
  }
}

export async function updateUserRoleOrStatus(req, res, next) {
  try {
    const { role, active, assignedWarehouse } = req.body;
    const updates = {};
    if (role && Object.values(ROLES).includes(role)) updates.role = role;
    if (typeof active === 'boolean') updates.active = active;
    if (assignedWarehouse !== undefined) updates.assignedWarehouse = assignedWarehouse || null;

    const user = await User.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true
    }).populate('assignedWarehouse', 'name code locationName');

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }
    res.json({ user });
  } catch (err) {
    next(err);
  }
}
