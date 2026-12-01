import pg from 'pg';
import { databaseOptions } from '../config.js';

export const pool = new pg.Pool(databaseOptions());
