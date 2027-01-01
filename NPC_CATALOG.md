# Catálogo de personagens

Abra **Ctrl+P → Catálogo de NPCs para jogadores**, ou o botão de pessoas da barra lateral.

1. Adicione a nota do personagem.
2. Edite a própria nota: tudo fora de `%% ... %%` será visível. Comentários podem ocupar várias linhas. Um comentário sem fechamento oculta até o fim da nota.
3. Confira a **Prévia para os jogadores**, selecione um retrato se desejar e marque **Disponível aos jogadores**.
4. Salve. Alterações posteriores na nota são transmitidas automaticamente.

Não há campos de descrição duplicados. O título vem do nome da nota. As propriedades YAML, comentários HTML e incorporações de outras notas ou imagens não são enviados. O Markdown é exibido com formatação; links para fichas liberadas abrem o painel de Personagens. Retratos continuam opcionais. Textos acima de 96 KB são cortados com aviso.

Na primeira atualização, cadastros antigos são preservados, mas precisam ser liberados novamente após conferir os segredos na prévia. A versão anterior é salva em `atlas-vtt/npc-catalog.json.bak`.

Remover um personagem do catálogo não apaga a ficha nem altera seu token. Notas renomeadas mantêm o cadastro; notas apagadas deixam de ser exibidas.

Os jogadores acessam o botão **Personagens** na página da sessão. Somente jogadores admitidos recebem o conteúdo. A lista é limpa ao encerrar a conexão. As notas não são hospedadas no GitHub Pages.

Página: https://pdias94.github.io/atlas-vtt-connect/
Código: https://github.com/pdias94/atlas-vtt-connect
Origem: https://github.com/evolJoaoBento/atlas-vtt-connect
Licença: AGPL-3.0-only. Os créditos originais são preservados.

O retrato usa a imagem escolhida no catálogo; se não houver uma, usa a propriedade `image` da ficha ou a primeira imagem local incorporada na parte pública da nota. Imagens dentro de comentários não são usadas. O botão Exibir retrato controla todas essas opções.

## Missões

Abra **Ctrl+P → Missões para jogadores** ou o ícone de pergaminho. Adicione uma quest, confira a prévia, marque **Disponível aos jogadores** e salve. Apenas notas com `atlas-type: quest` aparecem na seleção. O cadastro fica separado em `atlas-vtt/quest-catalog.json`; nenhuma missão é liberada automaticamente.

O botão **Missões** na página dos jogadores mostra as quests liberadas e seu status. O texto vem da nota, sem propriedades YAML nem comentários `%% ... %%`. Editar a nota atualiza o diário durante a sessão. A descrição ocupa o painel e tem botão Voltar. Abrir outro painel superior fecha o anterior.

## Links entre missões e personagens

Links `[[Nome]]`, `[[Nome|apelido]]` e links Markdown para uma ficha liberada abrem diretamente o personagem no painel da direita, mantendo a missão aberta na esquerda. A correspondência usa o nome da nota, inclusive em caminhos com pasta ou extensão `.md`. Notas não liberadas, nomes ambíguos e links externos permanecem como texto. Revogar um personagem remove os links disponíveis para ele.

## Pins ligados a mapas

Pins que apontam para `.atlasmap` aparecem como marcadores visuais, com ícone e nome quando configurado, sem ação ao clicar. Respeitam a névoa, a iluminação e a ocultação para o mestre. O arquivo do mapa de destino não é enviado. Os pins de notas continuam exigindo a opção de leitura e abrem suas notas normalmente.

## Cartas

Crie suas notas `.md` na pasta `cartas`, na raiz do cofre, ao lado de `personagens`. Subpastas são permitidas. Abra **Ctrl+P → Cartas para jogadores**, adicione uma carta, confira a prévia, marque **Disponível aos jogadores** e salve. Nenhuma carta é liberada automaticamente.

O botão de envelope **Cartas** abre o catálogo na página dos jogadores. A descrição tem Voltar e mostra a própria nota, ocultando propriedades YAML e comentários `%% ... %%`. Alterar a carta atualiza a sessão; retirá-la do catálogo não apaga o arquivo. O cadastro fica em `atlas-vtt/letter-catalog.json`.

Cartas e Missões alternam no lado esquerdo; Personagens permanece disponível à direita. Links para fichas liberadas abrem diretamente o personagem no painel direito. Ao encerrar a conexão, o catálogo é limpo da tela.
