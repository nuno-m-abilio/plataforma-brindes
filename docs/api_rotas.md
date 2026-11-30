# Contrato da API

Prefixo `/api`. Respostas em JSON. Erros: `{ "error": { "code": "...", "message": "..." } }`.
Rotas protegidas exigem o header `Authorization: Bearer <token>`.

| Método | Endpoint | Perfil | Descrição | 
| ----- | ----- | ----- | ----- | 
| POST | /auth/otp/request | Público | Solicita OTP por telefone | 
| POST | /auth/otp/verify | Público | Valida OTP e devolve JWT | 
| POST | /auth/admin/login | Público | Login do admin | 
| GET | /me | Cliente | Dados e saldo | 
| GET | /rewards | Cliente | Vitrine (apenas ativos) | 
| POST | /redemptions | Cliente | Realiza resgate | 
| GET | /me/redemptions | Cliente | Meus resgates | 
| GET | /stores | Admin | Lista lojas participantes | 
| GET | /admin/rewards | Admin | Lista brindes (inclui inativos) | 
| POST | /admin/rewards | Admin | Cria brinde | 
| PUT | /admin/rewards/:id | Admin | Atualiza brinde/estoque | 
| DELETE | /admin/rewards/:id | Admin | Exclusão lógica | 
| POST | /admin/points/import | Admin | Upload de CSV (multipart, campo "file") | 
| GET | /admin/redemptions | Admin | Lista resgates | 
| PATCH | /admin/redemptions/:id/status | Admin | RETIRADO ou CANCELADO | 
| GET | /admin/otp/balance | Admin | Saldo da franquia de SMS | 
| POST | /admin/otp/recharge | Admin | Recarrega a franquia (lote de 1.000) | 
| GET | /admin/otp/events | Admin | Recargas e falhas do SMS |
| GET | /admin/customers | Admin | Lista clientes ativos com saldo |
| GET | /admin/customers/:id/history | Admin | Extrato de um cliente |
| GET | /admin/points/imports | Admin | Histórico de importações de CSV |