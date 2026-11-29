# Contrato da API

Prefixo `/api`. Respostas em JSON. Erros: `{ "error": { "code": "...", "message": "..." } }`.
Rotas protegidas exigem o header `Authorization: Bearer <token>`.

| Método | Endpoint | Perfil | Descrição | 
| ----- | ----- | ----- | ----- | 
| POST | /auth/otp/request | Público | Solicita OTP por telefone | 
| POST | /auth/otp/verify | Público | Valida OTP e devolve JWT | 
| POST | /auth/admin/login | Público | Login do admin | 
| GET | /me | Cliente | Dados e saldo | 
| GET | /me/points/history | Cliente | Extrato de pontos | 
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

## Formatos

### Auth

O cliente não tem senha: receber o código por SMS é o login. O token vale 2 h.

**POST /auth/otp/request** — body `{ "phone": "5544999990001" }` (aceita máscara; só os dígitos são usados)
-> `200 { "message": "Código enviado por SMS.", "devCode": "123456" }` (`devCode` só com `DEV_SHOW_OTP=true`)

| Status | code | Quando | 
| ----- | ----- | ----- | 
| 400 | INVALID_PHONE | Telefone sem 10 a 15 dígitos | 
| 404 | PHONE_NOT_FOUND | Telefone fora da base (orientar a procurar uma loja) | 
| 429 | OTP_RATE_LIMIT | 3 pedidos em 10 min para o mesmo telefone | 
| 503 | OTP_QUOTA_EXHAUSTED | Franquia de SMS zerada | 
| 503 | SMS_UNAVAILABLE | Falha no envio do SMS | 

**POST /auth/otp/verify** — body `{ "phone": "...", "code": "123456" }` → `200 { "token": "...", "role": "CUSTOMER" }`

| Status | code | Quando | 
| ----- | ----- | ----- | 
| 400 | INVALID_PHONE | Telefone mal formatado | 
| 400 | OTP_INVALID | Código errado, expirado (5 min), já usado ou telefone sem código (mensagem genérica) | 
| 429 | OTP_BLOCKED | 3 tentativas erradas; é preciso pedir novo código | 

**POST /auth/admin/login** — body `{ "email": "...", "password": "..." }` → `200 { "token": "...", "role": "ADMIN" }`
Erros: `401 INVALID_CREDENTIALS` "E-mail ou senha inválidos." (o mesmo para e-mail inexistente e senha errada);
`429 ADMIN_LOGIN_BLOCKED` após 5 senhas erradas seguidas no mesmo e-mail (bloqueio de 15 min).

**GET /admin/otp/balance** → `200 { "total": 1000, "used": 800, "remaining": 200, "alert": true }`
`alert` fica `true` quando restam 20% ou menos da franquia.

**POST /admin/otp/recharge** — sem body. Soma 1.000 disparos ao total e devolve o mesmo formato de `/admin/otp/balance`.

**GET /admin/otp/events** → as 50 ocorrências mais recentes:
`200 [{ "id": 3, "type": "RECARGA", "amount": 1000, "detail": null, "createdAt": "...", "adminName": "Administrador" }]`
`type`: `RECARGA`, `FRANQUIA_ESGOTADA` (pedido de código bloqueado) ou `FALHA_ENVIO` (erro do provedor em `detail`).

### Pontos e Perfil do Cliente

**GET /me** → `200`

```
{
  "id": 1,
  "name": "Maria Silva",
  "phone": "5544999990001",
  "pointsBalance": 15,
  "updatedAt": "2026-11-28T18:00:00.000Z"
}

```

**GET /me/points/history** → `200`

```
[
  {
    "id": 10,
    "type": "CREDIT_PURCHASE",
    "points": 5,
    "description": "Compra importada - Loja Centro",
    "createdAt": "2026-11-28T18:00:00.000Z"
  },
  {
    "id": 11,
    "type": "DEBIT_REDEMPTION",
    "points": -10,
    "description": "Resgate: Camiseta Básica",
    "createdAt": "2026-11-28T19:00:00.000Z"
  }
]

```

**POST /admin/points/import** (multipart/form-data, campo `file`) → `200`

```
{
  "total": 50,
  "accepted": 48,
  "rejected": 2,
  "errors": [
    { "line": 12, "reason": "Telefone inválido" },
    { "line": 34, "reason": "Valor numérico inválido" }
  ]
}

```

| Status | code | Quando | 
| ----- | ----- | ----- | 
| 400 | INVALID_CSV | Arquivo ausente ou cabeçalho fora do padrão | 
| 409 | DUPLICATE_FILE | Este arquivo CSV já foi importado anteriormente | 

### Lojas, Brindes e Resgates

**GET /stores** → `200`

```
[
  { "id": 1, "name": "Loja Centro", "city": "Maringá" },
  { "id": 2, "name": "Loja Shopping", "city": "Maringá" }
]

```

**GET /rewards** (Cliente - apenas ativos) e **GET /admin/rewards** (Admin - todos) → `200`

```
[
  {
    "id": 1,
    "name": "Garrafa Térmica",
    "description": "Garrafa inox 500ml personalizada",
    "imageUrl": "https://exemplo.com/garrafa.jpg",
    "pointsCost": 10,
    "stock": 5,
    "storeId": 1,
    "storeName": "Loja Centro",
    "active": true
  }
]

```

**POST /admin/rewards** e **PUT /admin/rewards/:id** — body:

```
{
  "name": "Garrafa Térmica",
  "description": "Garrafa inox 500ml personalizada",
  "imageUrl": "https://exemplo.com/garrafa.jpg",
  "pointsCost": 10,
  "stock": 5,
  "storeId": 1
}

```

→ `200` (ou `201` no POST) devolvendo o objeto do brinde criado/atualizado.

| Status | code | Quando | 
| ----- | ----- | ----- | 
| 400 | VALIDATION_ERROR | Campos obrigatórios ausentes, loja inválida ou valores negativos | 
| 404 | REWARD_NOT_FOUND | Brinde não encontrado | 

**DELETE /admin/rewards/:id** → `200 { "message": "Brinde removido da vitrine." }`

**POST /redemptions** — body `{ "rewardId": 1 }` → `201`

```
{
  "id": 42,
  "code": "A8F9K2L1",
  "rewardName": "Garrafa Térmica",
  "pointsCost": 10,
  "status": "PENDENTE",
  "storeName": "Loja Centro",
  "createdAt": "2026-11-28T19:30:00.000Z"
}

```

| Status | code | Quando | 
| ----- | ----- | ----- | 
| 400 | INSUFFICIENT_POINTS | Saldo insuficiente para o brinde | 
| 400 | OUT_OF_STOCK | Brinde sem estoque disponível | 
| 404 | REWARD_NOT_FOUND | Brinde não existe ou está inativo | 

**GET /me/redemptions** → `200`

```
[
  {
    "id": 42,
    "code": "A8F9K2L1",
    "rewardName": "Garrafa Térmica",
    "pointsCost": 10,
    "status": "PENDENTE",
    "storeName": "Loja Centro",
    "createdAt": "2026-11-28T19:30:00.000Z"
  }
]

```

**GET /admin/redemptions** (aceita filtro opcional `?status=PENDENTE`) → `200`

```
[
  {
    "id": 42,
    "code": "A8F9K2L1",
    "customerName": "Maria Silva",
    "customerPhone": "5544999990001",
    "rewardName": "Garrafa Térmica",
    "pointsCost": 10,
    "storeName": "Loja Centro",
    "status": "PENDENTE",
    "emailSent": true,
    "createdAt": "2026-11-28T19:30:00.000Z"
  }
]

```

**PATCH /admin/redemptions/:id/status** — body `{ "status": "RETIRADO" }` (ou `"CANCELADO"`) → `200`

| Status | code | Quando | 
| ----- | ----- | ----- | 
| 400 | INVALID_STATUS_TRANSITION | Tentar alterar um resgate que não está `PENDENTE` | 
| 404 | REDEMPTION_NOT_FOUND | Resgate não encontrado | 
