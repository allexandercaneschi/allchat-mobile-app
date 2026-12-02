# Anexos, câmera e "Compartilhar" do Android

## Chat interno

- Botão da câmera (tira a foto na hora), galeria com seleção múltipla de fotos e vídeos, arquivos e
  mensagem de voz. Até **50 arquivos** por mensagem.
- O app envia arquivos de até **~2 GB** (`attachmentLimits.ts`): o React Native no Android mede o
  envio com um inteiro de 32 bits. O servidor aceita 10 GB; acima de 2 GB, usar o painel web.
- Na conversa: tocar abre o arquivo; segurar salva em Downloads. Arquivos acima de 100 MB e `.apk`
  vão direto para Downloads.
- Código: `src/screens/internal-chat/` (`MessageComposer`, `PendingFiles`, `VoiceRecorderBar`,
  `AttachmentList`) e `src/services/internal-chat/internalChatFiles.ts`.

## Conversa com cliente

- A resposta aceita até **15 arquivos** de **20 MB** cada (`src/constants/index.ts`), pela câmera,
  galeria ou arquivos (`src/store/conversation/replyAttachments.ts`).
- Como no painel web, WhatsApp, Instagram e TikTok recebem um arquivo por mensagem
  (`src/utils/replyMessages.ts`). Notas privadas e os demais canais levam todos numa só.
- A galeria é o seletor de fotos do próprio Android, não uma grade desenhada pelo app.

## Compartilhar de outro app para o ALLChat

O ALLChat aparece no menu "Compartilhar" do Android para qualquer tipo de arquivo (um ou vários) e
para texto e links. Quem compartilha escolhe **Chat interno** (conversa, sala ou colega) ou
**Clientes** (conversa aberta, com busca). **Nada é enviado sozinho**: a conversa abre com o
conteúdo no campo de mensagem, para revisar e enviar. Sem login feito, a tela só aparece depois de
entrar.

| Peça                                     | Onde                                                |
| ---------------------------------------- | --------------------------------------------------- |
| Filtros `SEND` / `SEND_MULTIPLE`         | plugin `expo-sharing` no `app.config.ts`            |
| Leitura do que veio do outro app         | `src/services/share/incomingShare.ts`               |
| Abertura da tela (app fechado ou aberto) | `src/screens/share-target/ShareReceiver.tsx`        |
| Escolha do destino                       | `src/screens/share-target/ShareTargetScreen.tsx`    |
| Entrada do conteúdo no chat interno      | rota `InternalChatConversation`, parâmetro `shared` |

Só são aceitos endereços `content://` de outros apps. Um endereço `file://` ou de um provedor do
próprio ALLChat é recusado, para um app não conseguir fazer o usuário enviar um arquivo privado do
ALLChat.

### Correção na biblioteca (`patches/expo-sharing@57.0.27.patch`)

- Um `.txt` compartilhado (tipo `text/plain`) chega como arquivo, não como texto.
- Descartar o compartilhamento não apaga as cópias que ainda serão enviadas (as antigas saem no
  compartilhamento seguinte).
- Reabrir o app pela lista de recentes não repete o compartilhamento anterior.

A biblioteca vem com um AAR pronto; por isso o `package.json` tem
`expo.autolinking.android.buildFromSource: ["expo-sharing"]`, sem o que a correção em Kotlin não
entra no APK. **Ao atualizar o `expo-sharing`, refazer ou remover o patch.**

## Roteiro de teste no aparelho

1. Chat interno: tirar uma foto, marcar várias na galeria, anexar um arquivo grande, gravar voz,
   cancelar um envio no meio, abrir e salvar um arquivo recebido.
2. Cliente no WhatsApp: enviar 3 fotos com legenda e conferir que chegam as 3.
3. Compartilhar, com o app **fechado** e depois **aberto**: uma foto, várias fotos, um PDF, um
   `.txt`, um link; para o chat interno e para um cliente.
4. Depois de compartilhar, reabrir o app pela lista de recentes: a tela de compartilhar não volta.
5. Gravar um áudio na conversa com cliente (o gravador passou a dividir as opções com o chat
   interno).
