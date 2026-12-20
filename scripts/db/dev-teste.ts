/** `npm run dev:teste`: abre o site no computador ligado ao banco de TESTES, sem tocar na produção. */
import { spawn } from 'node:child_process';
import { carregarEnvTeste } from './teste-env';

const env = carregarEnvTeste();
console.log('Site ligado ao banco de TESTES.');
const filho = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: {
    ...process.env,
    // O que já está no ambiente vale mais que o .env.local.
    NEXT_PUBLIC_SUPABASE_URL: env.url,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: env.anonKey,
    SUPABASE_SERVICE_ROLE_KEY: env.serviceKey,
    // Robôs e Instagram desligados: teste não manda nada para fora.
    TELEGRAM_BOT_TOKEN: '',
    INSTAGRAM_ACCESS_TOKEN: '',
    WHATSAPP_ACCESS_TOKEN: '',
  },
});
filho.on('exit', (codigo) => process.exit(codigo ?? 0));
