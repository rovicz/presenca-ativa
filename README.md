# PresençaAtiva Web

Primeira implementação funcional do controle pessoal de frequência acadêmica. Next.js App Router, React, TypeScript, CSS e Lucide. Interface em português.

## Executar

Requer Node.js 22+. Execute npm install e npm run dev. Sem credenciais, funciona em modo local, com persistência no navegador.

## Persistência remota (experimental)

Crie um projeto Supabase, copie .env.example para .env, preencha as chaves e URLs de conexão PostgreSQL (pooler e conexão de migrations). Execute npx prisma generate e npx prisma migrate dev --name initial. Configure confirmação de e-mail no Supabase. O modo remoto guarda um documento JSON por usuário, não compartilha dados locais automaticamente e não é adequado para edição concorrente.

## Validação

npm run typecheck, npm test, npm run build.

## Limitações

Modo local sem isolamento entre pessoas que compartilham o perfil de navegador. Não inserir dados sensíveis. A integração remota ainda é experimental. Modelagem relacional completa, onboarding, múltiplos semestres, cancelamentos/reposições, recuperação de senha, exclusão de conta, auditoria completa, API REST, PDF dedicado, fontes empacotadas e testes E2E estão pendentes.

## Estrutura

- `src/app` reúne as rotas do Next.js e os estilos globais.
- `src/features/attendance` concentra as regras de frequência, a validação dos dados, os componentes e a persistência no navegador.
- `src/lib` concentra os clientes de autenticação e banco de dados usados pelas rotas da API.

Use `npm run format` para aplicar o Prettier e `npm run format:check` para conferir a formatação.
