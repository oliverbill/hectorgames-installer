# Hecior games — instalador

Launcher local dos jogos HTML do Heitor. Abre com o filme **Hecior** e depois um menu para:

- Hector The Brave
- MineHector
- Mongo & Drongo
- RayHector
- RayHector Adventures
- SapoBros

Tudo corre em `127.0.0.1` — o arcade e cada jogo.

Repo: [github.com/oliverbill/hectorgames-installer](https://github.com/oliverbill/hectorgames-installer)

## Instalar

```bash
git clone https://github.com/oliverbill/hectorgames-installer.git
cd hectorgames-installer
sh bin/install.sh
```

Ou duplo-clique em `install.command`.

Isto cria:

- `~/Games/HectorArcade/` — launcher, abertura, cópias dos jogos
- `~/Applications/Hector Arcade.app` — atalho no Launchpad
- um LaunchAgent que às 06:00 busca atualização no GitHub Pages (branch `main` de cada repo, a mesma árvore publicada)

## Jogar

Abre **Hector Arcade** em Aplicações, ou:

```bash
~/Games/HectorArcade/bin/launch.sh
```

Espaço / clique em **Pular** salta a abertura. Escape volta ao menu.

## Atualização

No máximo **1× por dia**. Na abertura do app, se a última busca tiver mais de 24 h, corre em fundo. Sem rede, fica a cópia local (na instalação, se o GitHub falhar, usa as pastas em `~/vscode-projects/`).
