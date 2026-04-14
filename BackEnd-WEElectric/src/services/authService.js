import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'
import { pool } from '../database/connection.js'
import * as userRepo from '../repositories/userRepository.js'

function generateToken(payload) {
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN })
}

export async function registerUser(data) {
  const existing = await userRepo.findByEmail(data.email)
  if (existing) {
    const error = new Error('Email já cadastrado')
    error.status = 409
    throw error
  }

  const senha_hash = await bcrypt.hash(data.senha, 12)

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const user = await userRepo.create({
      nome_completo: data.nome_completo,
      sexo: data.sexo,
      data_nascimento: data.data_nascimento,
      email: data.email,
      senha_hash,
      rua: data.rua,
      numero: data.numero,
      bairro: data.bairro,
      cidade: data.cidade,
      estado: data.estado,
      cep: data.cep,
    }, client)

    await userRepo.addVehicleTypes(user.id, data.tipos_veiculo, client)

    await client.query('COMMIT')

    const token = generateToken({ id: user.id, email: user.email })

    return {
      user: { ...user, tipos_veiculo: data.tipos_veiculo },
      token,
    }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

export async function loginUser({ email, senha }) {
  const user = await userRepo.findByEmail(email)
  if (!user) {
    const error = new Error('Email ou senha inválidos')
    error.status = 401
    throw error
  }

  const senhaValida = await bcrypt.compare(senha, user.senha_hash)
  if (!senhaValida) {
    const error = new Error('Email ou senha inválidos')
    error.status = 401
    throw error
  }

  const token = generateToken({ id: user.id, email: user.email })

  const { senha_hash, ...userData } = user
  const tipos_veiculo = await userRepo.getVehicleTypes(user.id)

  return {
    user: { ...userData, tipos_veiculo },
    token,
  }
}

export async function getUserProfile(userId) {
  const user = await userRepo.findById(userId)
  if (!user) {
    const error = new Error('Usuário não encontrado')
    error.status = 404
    throw error
  }

  const tipos_veiculo = await userRepo.getVehicleTypes(userId)

  return { ...user, tipos_veiculo }
}

export async function updateUserProfile(userId, data) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const updated = await userRepo.updateBasicData(userId, data, client)
    if (!updated) {
      const error = new Error('Usuário não encontrado')
      error.status = 404
      throw error
    }

    await userRepo.replaceVehicleTypes(userId, data.tipos_veiculo, client)

    await client.query('COMMIT')

    return { ...updated, tipos_veiculo: data.tipos_veiculo }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}
