# Arquitetura: Caderno de Senhas

## Decisão central

Um caderno de senhas em localStorage puro seria um risco vendido como produto. Eu só construí este item porque deu para fazer o cofre de verdade no navegador, com WebCrypto, sem biblioteca externa e sem criptografia inventada por mim. Se a WebCrypto não existe no contexto, o código lança erro e não salva nada.

## Criptografia

1. A senha mestra vira material de chave PBKDF2. Eu derivo uma chave AES-GCM de 256 bits com SHA-256, 600.000 iterações e salt aleatório de 32 bytes gerado na criação do cofre.
2. A chave derivada é marcada como não extraível. Enquanto o cofre está aberto, a sessão guarda somente essa chave, o salt e os dados decifrados, na memória da página. A senha mestra não fica guardada nem na sessão.
3. Cada gravação gera um IV aleatório novo, de 12 bytes, com a aleatoriedade do sistema. O salt permanece o do cofre, como é o desenho normal de um cofre: trocar o salt a cada gravação exigiria manter a senha mestra na memória, o que é pior.
4. Formato, algoritmo, iterações e salt entram como dados associados do AES-GCM. Adulterar qualquer um deles, o IV ou o conteúdo, faz a autenticação falhar.
5. Senha errada e arquivo adulterado devolvem a mesma mensagem, de propósito.

## Envelope salvo

O localStorage, na chave `luduran.caderno-senhas.cofre.v1`, guarda somente um JSON com formato, parâmetros do PBKDF2, salt em base64, IV em base64 e conteúdo cifrado em base64. Nenhum nome de serviço, usuário, senha ou senha mestra aparece ali. Os testes provam isso.

Na importação, eu confiro o envelope antes de trocar qualquer coisa: formato conhecido, PBKDF2 com SHA-256, iterações entre 100.000 e 2.000.000, salt de 16 a 64 bytes, IV de 12 bytes e conteúdo com tamanho mínimo. Isso recusa cofre enfraquecido e também arquivo montado para travar a página com iterações absurdas.

## Sessão e trava

* Botão de travar agora.
* Trava automática depois de 5 minutos sem uso.
* Trava quando a aba sai da tela.
* Ao travar, eu descarto a sessão, limpo a lista da tela e zero os formulários.
* Senha mascarada por padrão. Mostrar dura 15 segundos. Copiar avisa que a área de transferência fica com a senha até a próxima cópia.

Limite honesto da memória: JavaScript não me deixa apagar bytes da memória com garantia. Eu descarto as referências e limpo a tela, e não prometo mais do que isso.

## O que eu recusei construir

* Recuperação de senha mestra. Não há cópia dela em lugar nenhum, então não há o que recuperar.
* CSV, planilha, texto puro e impressão de senhas. A folha de impressão esconde o conteúdo principal.
* Sincronização, conta, servidor e preenchimento automático. Isso é outro produto, com outra responsabilidade, e a página diz ao cliente para avaliar um gerenciador estabelecido se ele precisa disso.
* Campo de código de recuperação de banco. A nota é livre e o rótulo desaconselha.

## Segurança da página

Content Security Policy restritiva em meta, `referrer` desligado, escape de HTML em todo texto da pessoa, endereço aceito somente com http ou https, sem `eval`, sem script externo e sem chamada de rede. A CSP em meta não substitui cabeçalhos do servidor em uma publicação futura, e a publicação precisa ser em HTTPS.

## Acessibilidade e responsividade

Rótulo em cada campo, link para pular ao conteúdo, foco visível, mensagens com `aria-live` e uma coluna no celular.

## Testes

`tests/test.js` roda na WebCrypto do Node 19 ou mais novo, a mesma API do navegador, sobre o mesmo `core.js` da página. A suíte prova ida e volta da cifra, senha errada, adulteração de conteúdo, IV e iterações, recusa de cofre fraco e de formato estranho, salt diferente entre cofres, IV novo por gravação, chave não extraível, gerador de senha e ausência de texto puro. A conferência visual, de teclado e em navegador real continua necessária antes de qualquer publicação.
