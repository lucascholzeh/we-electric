import * as authService from '../services/authService.js'

export async function register(req, res, next) {
  try {
    const result = await authService.registerUser(req.body)
    res.status(201).json({ success: true, data: result })
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, error: err.message })
    }
    next(err)
  }
}

export async function login(req, res, next) {
  try {
    const result = await authService.loginUser(req.body)
    res.status(200).json({ success: true, data: result })
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, error: err.message })
    }
    next(err)
  }
}

export async function me(req, res, next) {
  try {
    const user = await authService.getUserProfile(req.user.id)
    res.status(200).json({ success: true, data: user })
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, error: err.message })
    }
    next(err)
  }
}

export async function updateMe(req, res, next) {
  try {
    const user = await authService.updateUserProfile(req.user.id, req.body)
    res.status(200).json({ success: true, data: user })
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, error: err.message })
    }
    next(err)
  }
}
