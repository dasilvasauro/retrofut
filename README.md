# RETROFUT ⚽

Jogo de futebol 3D com estética **PlayStation One (PS1)** e jogabilidade inspirada na linha **Pro Evolution Soccer**, preparado para **PWA (Web/Mobile)**, **Desktop (Linux)** e **Android**.

## Recursos Implementados

- **Estética PlayStation One**: Jogadores com proporções humanas realistas em low-poly, texturas pixeladas (gramados variados, uniformes detalhados com numeração nas costas e cores fiéis às bandeiras), faces 2D estáticas (sem abrir boca), renderização opcional em baixa resolução + filtro scanline/CRT e iluminação dinâmica por horário do dia + chuva 3D.
- **Banco de Dados Global**:
  - **27 Ligas fictícias** (>460 clubes com ratings calibrados com base nas ligas e equipes reais) — mais ligas que o PES 2021.
  - **64 Seleções Nacionais** formadas com os melhores jogadores de cada país.
  - **76 Estádios** espalhados pelo mundo (jogos de ligas nacionais ocorrem em estádios do próprio país da liga).
  - **Uniformes Casa e Fora** acompanhando sempre as cores da bandeira de cada equipe.
- **Torneios & Modos**:
  - **Partida Rápida** totalmente customizável (estádio, clima, horário, bola, duração e dificuldade).
  - **Copa & Campeonato** com salvamento automático (`localStorage`): Copa do Mundo (64 seleções com 16 grupos + mata-mata), Libertadores Retro, Champions Cup Retro, AFC Champions Retro e todas as 27 Ligas Nacionais.
  - **Treino**: Treino livre (só seu time ou contra reservas), treino de falta com escolha do local da bola no campo, escanteios, pênaltis e laterais.
- **Jogabilidade PES & Regras Completas**:
  - Regras de impedimento, faltas, árbitro em campo aplicando cartão amarelo e vermelho (expulsão), laterais, escanteios e tiros de meta respeitando as linhas do campo.
  - Animações de reclamação ao árbitro, dor no chão após carrinho, desapontamento ao sofrer gol e comemorações.
  - Cobranças de falta estilo PES (câmera atrás do batedor + barreira defensiva), escanteios e laterais.
  - **Finta de Chute** (carregar Chute e cancelar com Passe), pressão defensiva sem falta, carrinho, cansaço (stamina), menu de pausa com câmeras/táticas/substituições e **Replay de Gol com Câmera Livre**.
- **Áudio Sintetizado**: Música de fundo estilo PS1, torcida dinâmica, som de chuva, toques de bola, trave, apito do árbitro e grunhidos em contato de carrinho.

## Como Executar

### Web / PWA
```bash
npm install
npm run dev
```
Para build de produção PWA (instalável no navegador Desktop e Android):
```bash
npm run build
npm run preview
```

### Desktop (Linux via Electron)
```bash
npm install -D electron
npm run desktop
```

### Android (via Capacitor)
```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npm run android:sync
npm run android:open
```
