import postgres from 'postgres';
import { config } from './config.js';

export const sql = postgres(config.databaseUrl, {
  max: 10,
  transform: postgres.camel,
  onnotice: () => {},
  // 'date' sütunlarını saat dilimi kaymasın diye 'YYYY-MM-DD' metni olarak taşı
  types: {
    date: { to: 1082, from: [1082], serialize: (x: string) => x, parse: (x: string) => x },
  },
});
export type Sql = typeof sql;
