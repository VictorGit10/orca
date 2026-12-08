# Orça

Aplicativo de finanças pessoais em português brasileiro (BRL). Funciona no
navegador, instala como app no celular (PWA). No modo offline, roda **sem
servidor e sem cadastro** — seus dados ficam no seu aparelho. Para sincronizar
entre aparelhos, usa uma conta Supabase **sua**, com login por e-mail e código.

**▶ [Experimente agora](https://victorgit10.github.io/orca/)** — demo pública,
sem cadastro, com dados de exemplo. Nada do que você fizer nela sai do seu
navegador.

A versão de uso diário do autor fica em
[orca-victor.github.io](https://orca-victor.github.io/) e é **fechada**: só
e-mails cadastrados entram. Ela não é uma demo aberta.

### Duas formas de usar

| | **Testar** | **Usar de verdade** |
| --- | --- | --- |
| Onde | [victorgit10.github.io/orca](https://victorgit10.github.io/orca/) | Sua própria cópia (GitHub Pages, Netlify, Vercel, onde quiser) |
| Dados | Só no navegador, com dados de exemplo | Seus dados, com login e sincronizando entre aparelhos |
| Some se… | você limpar os dados do site | nunca — ficam no seu Supabase |
| Precisa de | nada, é só abrir | conta grátis no Supabase + login configurado + ~20 min |

A demo existe para você ver como o app pensa antes de investir tempo nele. Ela
roda **sem Supabase de propósito**: não precisa de banco nem de login, e nada
do que você fizer nela sai do navegador. A versão com sincronização usa
Supabase Auth + RLS (veja
[Entendendo a segurança](#entendendo-a-segurança-leia-antes-de-publicar)).

Gostou? A seção [Sincronizando entre dispositivos](#sincronizando-entre-dispositivos-supabase)
monta a sua.

---

## A ideia: chegar no saldo livre e distribuir

A maioria dos apps de finanças pede para você categorizar o passado. O Orça faz
o contrário: ele responde **"quanto eu realmente posso gastar este mês?"** e
deixa você decidir para onde esse dinheiro vai.

O caminho é sempre o mesmo:

```
   Saldo real informado        o que você tem hoje na conta, já descontadas
                               as faturas de cartão do mês anterior
 + Entradas do mês             salário e outras receitas
 + Ressarcimentos pendentes    o que vão te devolver
 ─────────────────────────────
 − Gastos fixos                aluguel, condomínio, assinaturas
 − Reserva de emergência       o que não pode ser tocado
 − Parcelas futuras            o que já está comprometido no cartão
 − Pote de investimentos       o que já foi separado para investir
 − Potes de objetivos          o que já foi guardado para metas como TV, viagem
 ─────────────────────────────
 = SALDO LIVRE                 o número que importa
```

O **saldo livre** é o que sobra de verdade. A partir dele você distribui: quanto
vai para cada categoria (Mercado, Transporte, Restaurantes…), quanto vai para
investimento e quanto vai para os aportes dos objetivos. O app mostra o tempo
todo se essa distribuição cabe no saldo livre ou se você se comprometeu além do
que tem.

Na tela Início, o **Restante do mês** é o que ainda sobra do valor que você
distribuiu para as categorias: a soma das metas menos os gastos registrados
nelas. Os gastos consomem as metas; não mudam o saldo livre. Investimento,
objetivos e o que ainda não foi distribuído aparecem à parte, e gastos fora do
padrão não entram nas metas.

Depois é só registrar os gastos. As metas e o remanejamento se ajustam sozinhos;
o saldo livre não muda com gastos de categoria.

### Por que o saldo é informado, e não calculado

O app **zera o saldo em toda virada de mês, de propósito**. Ele não tenta
adivinhar quanto sobrou nem conciliar extrato: uma vez por mês você olha suas
contas, subtrai as faturas e diz o número. É a única tarefa manual, e é ela que
mantém o resto honesto. O botão **Calc** ao lado do campo faz a soma
(contas − faturas) para você.

### O fluxo mensal

1. **Uma vez só:** cadastre gastos fixos, entradas, metas por categoria e reserva.
2. **Todo dia 1º:** informe o saldo real (use o **Calc**) e distribua o saldo livre.
3. **Durante o mês:** registre os gastos no botão **+**.
4. **Durante o mês:** registre os gastos. Se for algo fora do padrão (viagem,
   presente grande), marque como **extraordinário** — sai do caixa, mas não
   distorce metas e médias.
5. **Planeje objetivos:** em **Análise → Planejar**, crie metas como “TV nova”
   e defina um aporte mensal.
6. **Virada de mês:** automática — o pote de investimentos e os objetivos
   acumulam a meta, os ressarcimentos pendentes continuam valendo e o mês
   fechado é arquivado na aba **Análise**.

---

## Funcionalidades

- Cadastro único de despesas fixas, receitas, metas por categoria e reserva
- Saldo informado mensalmente, com **calculadora** integrada (contas − faturas)
- **Remanejamento** do saldo livre entre categorias e investimento
- Rollover mensal automático, com arquivamento do mês fechado
- **Aba Análise:** meta × gasto por categoria, quanto passou de cada meta,
  variação mês a mês, média dos meses fechados e evolução da reserva
- **Exportar / Importar JSON** como backup (botão `?` → *Seus dados são seus*)
- **Modo Avançado** na Home: projeção de fechamento, ritmo por categoria e “quantas ainda cabem”
- **Gastos extraordinários:** saem do caixa, mas não distorcem metas, médias e projeções
- **Objetivos de poupança** (ex.: TV, viagem) com aporte mensal, progresso e previsão
- **Login por e-mail e código** (Supabase Auth), restrito a membros da família
- Sincronização opcional entre dispositivos via Supabase, em tempo real
- PWA instalável, funciona offline

---

## Rodando localmente

Requer Node 20.19+ (ou 22.12+).

```bash
git clone https://github.com/VictorGit10/orca.git
cd orca
npm install
npm run dev
```

Pronto — o app abre já funcionando, com dados de exemplo, sem configurar nada.
Tudo fica no `localStorage` do navegador. Se você criar um `.env.local` com as
variáveis do Supabase, o app passa a pedir login antes de mostrar os dados.

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento com HMR |
| `npm run build` | Build de produção em `dist/` |
| `npm run preview` | Serve o `dist/` para conferir antes de publicar |
| `npm run test` | Testes (Vitest) |
| `npm run lint` | ESLint |
| `npm run backup` | Baixa seus eventos do Supabase para um JSON (pede o código do e-mail) |

---

## Sincronizando entre dispositivos (Supabase)

Sem isto o app funciona normalmente, só que os dados não saem do aparelho.
Nada neste repositório aponta para o banco do autor: cada pessoa usa o seu.
Com Supabase, o app usa **login por e-mail e código** e só mostra os dados para
quem estiver cadastrado em `orca_membros`.

**1.** Crie uma conta grátis em [supabase.com](https://supabase.com) e um projeto novo.

**2.** No **SQL Editor**, rode os dois scripts **nesta ordem**:

1. [`supabase/schema.sql`](supabase/schema.sql) — cria a tabela `events`, liga o
   RLS e o Realtime.
2. [`supabase/002_login.sql`](supabase/002_login.sql) — fecha a tabela para quem
   não entrou, cria `orca_membros` e as funções de acesso.

Se o seu projeto já tem a tabela `events` em uso, **não rode o `schema.sql` de
novo**: rode só o `002_login.sql`.

**3.** Em **Authentication → Providers**, confira se **Email** está ligado (é o
padrão). Em **Authentication → Email Templates → Magic Link**, inclua
`{{ .Token }}` no corpo do e-mail se quiser que o código de 6 dígitos apareça —
o link `{{ .ConfirmationURL }}` já funciona sozinho.

**4.** Crie a primeira pessoa em **Authentication → Users → Add user** (marque
*Auto Confirm User*). O app usa `shouldCreateUser: false`: ele não cria contas
sozinho, só entra com e-mails que já existem.

**5.** Cadastre essa pessoa como membro da família. No SQL Editor:

```sql
insert into public.orca_membros (user_id, family_id)
select id, '<seu-family-id>' from auth.users where email = '<seu-email>';
```

**6.** Copie as credenciais em **Settings → API**: *Project URL* e a
*publishable key* (ou *anon key*).

**7.** Crie seu `.env.local`:

```bash
cp .env.example .env.local
```

**8.** Preencha as três variáveis obrigatórias. Para o `FAMILY_ID`, gere um valor aleatório:

```bash
node -e "console.log(crypto.randomUUID())"
```

**9.** Se você vai publicar em qualquer endereço que não seja o do autor
(Netlify, Vercel, domínio próprio), adicione o domínio a `VITE_ORCA_HOSTS`.
Para desligar de vez o aviso de mudança, deixe `VITE_ORCA_NOVO_ENDERECO` vazio.
Sem isso, um domínio não listado mostra o aviso e redireciona para o site do
autor. Veja o [`.env.example`](.env.example).

**10.** `npm run dev` — o app pede o e-mail, envia o código e, depois do login,
mostra os dados. Abra em outro aparelho com o mesmo `.env.local` e a mesma
conta; os dois passam a conversar.

### Entendendo a segurança (leia antes de publicar)

Este é o ponto que mais confunde, então vale ser explícito.

**A `anon key` ser pública é normal e esperado.** Ela vai embutida no
JavaScript do site — qualquer pessoa que abra o seu app consegue lê-la, e não há
como evitar isso num app que roda inteiro no navegador. No Supabase, quem
protege os dados não é a chave: é o **RLS** (Row Level Security) da tabela.

**Com o `002_login.sql`, a proteção é o login + a membresia.** As políticas
`orca_ler` e `orca_gravar` só liberam `SELECT` e `INSERT` para usuários
`authenticated` cujo `family_id` esteja em `orca_minhas_familias()` — ou seja,
para e-mails que você cadastrou em `orca_membros`. Quem não entrou, ou entrou
com um e-mail sem linha na tabela, não lê nem grava nada.

- O `family_id` continua separando famílias, mas **não é mais segredo**: ele vai
  no bundle. Use um UUID aleatório mesmo assim, para evitar colisão e deixar o
  escopo claro.
- O `family_id` sozinho **não basta** para entrar: sem uma linha em
  `orca_membros`, o app mostra "Esta conta não tem acesso".
- Não existem políticas de `UPDATE` nem de `DELETE`. Com o RLS ligado, ninguém
  consegue apagar ou alterar eventos usando a chave pública — no pior caso, um
  membro insere eventos novos.
- Quem tem o link do site **não** tem acesso aos dados: vê a tela de login. A
  versão de uso diário do autor é publicada assim, com as variáveis embutidas e
  o login ligado.

**Se você ainda não rodou o `002_login.sql`**, o modelo é o antigo: as políticas
abertas do `schema.sql` deixam qualquer portador da `anon key` ler e gravar, e o
`family_id` vira a única barreira. Não publique uma versão com variáveis nesse
estado. O caminho recomendado é sempre rodar os dois scripts.

**Atualizando da v1.2 para a v1.3:** não há mudança de schema no Supabase. Os
campos novos (`objs`, `extra`, `fixTot`, `instMonth`, `incTot`) viajam no JSONB
da tabela `events`, e os novos tipos de evento são aditivos. Atualize **todos os
aparelhos** antes de criar objetivos ou marcar extraordinários: um snapshot
gerado por cliente antigo não conhece esses campos e pode ocultá-los.

---

## Publicando

O build é estático: qualquer hospedagem de arquivos serve.

**As variáveis são embutidas no momento do build**, não lidas em tempo de
execução. Quem builda precisa tê-las. Com o login e o RLS ligados, isso é
esperado: a `anon key` é pública e quem protege os dados é o `002_login.sql`,
não o segredo da chave.

| Ambiente | Como publica | Variáveis | Para quê |
| --- | --- | --- | --- |
| **Demo pública** | workflow `.github/workflows/pages.yml`, manual | nenhuma → offline | demonstração |
| **Instância pessoal** | `scripts/publicar-pages.sh` | do seu `.env.local` | uso diário com login |
| **Sua cópia** | Netlify, Vercel ou GitHub Pages | no painel do serviço | uso pessoal |

> **Sem o `002_login.sql`, não publique um build com as suas variáveis.** O
> `family_id` sozinho é obscuridade, não segurança. Com o 002 aplicado,
> publicar as variáveis é o comportamento normal: o visitante vê o login, não
> os seus dados.

### Instância pessoal do autor (GitHub Pages)

O autor mantém o uso diário em [orca-victor.github.io](https://orca-victor.github.io/).
O script [`scripts/publicar-pages.sh`](scripts/publicar-pages.sh) builda com o
`.env.local`, roda os testes e publica em dois repositórios de site:

- `orca-victor/orca-victor.github.io` → o endereço novo;
- `apps-victor/orca` → o endereço antigo, que envia a fila pendente e avisa da
  mudança.

Ele tem caminhos e repositórios fixos do autor. Se você for usar, troque-os
pelos seus; para uma cópia própria, o caminho mais simples é Netlify ou Vercel.

### Netlify (arrastando o `dist/`)

```bash
npm run build
```

O build lê o seu `.env.local` e embute as credenciais. Arraste a pasta `dist/`
para o Netlify e pronto. Se o site não estiver em `orca-victor.github.io`,
confira `VITE_ORCA_HOSTS` no `.env.local` antes do build. O login é configurado
no Supabase (Auth + `002_login.sql`), não no Netlify.

### Netlify (conectado ao GitHub)

O build roda nos servidores do Netlify, que **não têm o seu `.env.local`**.
Cadastre as três variáveis em **Site configuration → Environment variables**:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_SUPABASE_FAMILY_ID`

Se o site não estiver em `orca-victor.github.io` (incluindo o endereço
`*.netlify.app`), cadastre o domínio em `VITE_ORCA_HOSTS`; para desligar de vez
o aviso de mudança, deixe `VITE_ORCA_NOVO_ENDERECO` vazio. Senão o site publica
em modo offline ou cai no aviso de mudança. O [`netlify.toml`](netlify.toml) já
traz o comando de build e a pasta de publicação.

### GitHub Pages (a demo)

O Pages serve arquivos estáticos e **não roda `npm run build` sozinho**. O
workflow [`.github/workflows/pages.yml`](.github/workflows/pages.yml) faz isso —
e roda **só quando acionado à mão**, para que nenhum push publique nada sem
querer:

1. **Settings → Pages → Source:** *GitHub Actions* (uma vez só).
2. **Actions → Deploy no GitHub Pages → Run workflow.**

Ele builda sem as variáveis, ou seja, em modo offline — que é o certo para uma
demo pública. A instância pessoal com login é publicada pelo
`publicar-pages.sh`, não por esse workflow.

Para buildar a versão de subpasta na sua máquina, o `base` precisa saber onde o
site vai morar (`usuario.github.io/orca/`):

```bash
BASE_PATH=orca npm run build
```

Sem isso a página sobe em branco: o HTML procura os assets na raiz do domínio e
eles estão numa subpasta. Para um site de usuário/organização
(`orca-victor.github.io`), não use `BASE_PATH`: o site mora na raiz.

> No **Git Bash** do Windows, um valor começando com `/` é convertido para um
> caminho do Windows (`/orca/` vira `C:/Program Files/Git/orca/`). Por isso o
> `vite.config.js` usa só o último segmento do valor — `orca`, `/orca/` ou o
> caminho mangled funcionam igual.

---

## Backup

Se você **não** usa Supabase, seus dados existem em um lugar só: o
`localStorage` deste navegador. Limpar os dados do site apaga tudo. Use
`?` → **Exportar JSON** de vez em quando.

Se você **usa** Supabase, a tabela `events` é append-only (nada é apagado ou
sobrescrito), mas ainda assim vale ter uma cópia local. Com o login ligado, o
RLS exige uma sessão autenticada:

```bash
npm run backup
```

O comando pede o e-mail cadastrado e o código que chega nele — ou usa
`SUPABASE_SERVICE_ROLE_KEY` do `.env.local`, se você preferir rodar sem
interação. O arquivo vai para `./backups/`, que é ignorado pelo Git. O
**Exportar JSON** do app continua sendo o backup mais simples e funciona
offline.

---

## Documentação

- [`AGENTS.md`](AGENTS.md) — memória técnica comum, o que qualquer IA lê antes de mexer no código
- [`CLAUDE.md`](CLAUDE.md) — importa o `AGENTS.md` para o Claude Code
- [`docs/ARQUITETURA-INTERNA.md`](docs/ARQUITETURA-INTERNA.md) — detalhe técnico, arquivo por arquivo
- [`ARCHITECTURE.md`](ARCHITECTURE.md) — Local-First, Event Sourcing, login e snapshots
- [`DESIGN.md`](DESIGN.md) — o design system ("The Financial Editorial")
- [`supabase/schema.sql`](supabase/schema.sql) + [`supabase/002_login.sql`](supabase/002_login.sql) — banco, RLS e login

## Stack

React 19 · Vite 8 · Supabase (opcional: sync + Auth) · Vitest · estilização
inline, sem framework CSS.

## Licença

[MIT](LICENSE).
