# Catálogo de NPCs — fork de pdias94

Esta versão mantém o Connect original e acrescenta um catálogo público de personagens na página web dos jogadores. Não é necessário colocar o NPC no mapa ou entregar seu token a um jogador.

## Para o mestre

1. No Obsidian, abra **Ctrl+P → Connect for Atlas VTT (pdias94): Catálogo de NPCs para jogadores**. Também existe um botão de pessoas na barra lateral.
2. Clique em **Adicionar personagem** e selecione a nota correspondente no cofre. Apenas o nome do arquivo é usado como sugestão; a história e as notas do mestre não são copiadas.
3. Escolha o nome público e, se desejar, uma imagem do cofre.
4. Preencha os campos **Ocupação**, **Localização**, **Aparência** e **O que sabemos**.
5. Ligue somente os campos que os jogadores podem ler e marque **Disponível aos jogadores**.
6. Clique em **Salvar e atualizar jogadores**. A lista é atualizada durante a sessão.

Desative **Disponível aos jogadores** para retirar o NPC da lista, ou use **Remover do catálogo** para excluir seu cadastro público. Isso não apaga a nota ou o token.

Os cadastros ficam em `atlas-vtt/npc-catalog.json`, dentro do cofre. O arquivo anterior é preservado em `atlas-vtt/npc-catalog.json.bak`. Esses arquivos não são publicados junto da página web.

## Para os jogadores

Entre normalmente pelo novo link da sessão. O botão **Personagens**, no alto da tela, abre a lista, com busca por nome. Clique em um personagem para consultar os campos liberados pelo mestre. Nenhuma ficha de combate é liberada por esse catálogo.

A lista é enviada somente depois que o mestre autoriza a entrada. Ela é atualizada quando o mestre salva alterações e limpa quando a sessão termina ou a conexão é interrompida. Os dados ficam na memória dessa página, sem um catálogo de campanha hospedado no GitHub Pages.

Retratos são miniaturas produzidas localmente; somente a miniatura liberada é transmitida. O conteúdo público é texto simples: código HTML e links de notas do Obsidian não são executados nem resolvidos.

## Página web e instalação

- Página desta versão: `https://pdias94.github.io/atlas-vtt-connect/`.
- Código do fork: `https://github.com/pdias94/atlas-vtt-connect`.
- Origem: `https://github.com/evolJoaoBento/atlas-vtt-connect`.
- Licença mantida: AGPL-3.0-only, com os créditos e avisos do projeto original.

O ID instalado continua sendo `atlas-vtt-connect`, para preservar as configurações existentes e evitar duas versões ativas ao mesmo tempo. O nome exibido identifica o fork. O endereço padrão dos jogadores passa a ser o de pdias94; endereços personalizados que não sejam os antigos padrões do criador são preservados.

O build do plugin é `npm run build`. O da página dos jogadores é `npm run build:page`, publicado pelo workflow de GitHub Pages do repositório. A primeira versão do catálogo aparece no cliente web; clientes que usam somente a interface de jogador do Obsidian continuam com os recursos originais.
