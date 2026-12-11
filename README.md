# Caderno de Senhas

Eu sou Lucas Duran, fundador da Luduranoficiall, e fiz este produto como cofre local de verdade, não como caderno bonito. As senhas são criptografadas no próprio navegador e eu não recebo, não guardo e não consigo ler nada do que você salva.

## Preço

* Português: a partir de R$ 67.
* Inglês: from US$ 14.
* Espanhol: desde €12.

## Criptografia, sem fingimento

* Chave derivada com PBKDF2, SHA-256, 600.000 iterações e salt aleatório de 32 bytes por cofre.
* AES-GCM de 256 bits, com IV aleatório de 12 bytes gerado a cada gravação.
* Os parâmetros do cabeçalho entram como dados associados do AES-GCM. Adulterar salt, iterações, IV ou conteúdo faz a abertura falhar.
* A chave derivada não é extraível: nem o meu código consegue ler os bytes dela.
* A senha mestra nunca é salva em lugar nenhum. No aparelho fica somente o envelope cifrado.
* Eu uso a WebCrypto do navegador, sem biblioteca externa e sem inventar criptografia própria. Se o navegador não oferece WebCrypto no contexto, o produto recusa salvar em vez de fingir segurança.

## O que eu entrego

* Criação do cofre com senha mestra de pelo menos 12 caracteres, conferência e aceite claro de que não há recuperação.
* Serviço, endereço, usuário, senha e nota, com busca, edição e exclusão.
* Senhas mascaradas, com mostrar por 15 segundos e copiar com aviso sobre a área de transferência.
* Gerador de senha forte com aleatoriedade do sistema e amostragem sem viés.
* Trava manual, trava automática em 5 minutos sem uso e trava quando a aba sai da tela.
* Exportação e importação somente do cofre cifrado.

## Limites honestos

Não existe recuperação de senha. Se você esquecer a senha mestra, ninguém abre o cofre, nem eu.

Não existe CSV, planilha nem impressão de senhas, de propósito. A página não imprime o conteúdo do cofre.

Este cofre é local e simples: não sincroniza entre aparelhos, não preenche senha sozinho nos sites e não tem aplicativo de celular. Se você precisa de sincronização e preenchimento automático, avalie um gerenciador estabelecido, inclusive os que têm plano gratuito. O que eu vendo é um cofre local auditável, em pagamento único, sem conta e sem mensalidade.

A criptografia protege o cofre travado. Ela não protege aparelho com vírus, tela sendo filmada ou cofre aberto na mão de outra pessoa.

## Como rodar

Abra `index.html` em um navegador moderno, em contexto seguro, ou sirva a pasta com qualquer servidor estático em HTTPS. Não há instalação nem dependência de rede.

## Testes

Com Node 19 ou mais novo, rode:

```bash
node tests/test.js
```

A suíte usa a WebCrypto do Node, a mesma API do navegador, e prova: cifrar e decifrar, senha errada falha, conteúdo adulterado falha, IV adulterado falha, iterações adulteradas falham, cofre fraco recusado, salt diferente entre cofres, IV novo a cada gravação, chave não extraível e ausência de texto puro no arquivo salvo.

## Estrutura

* `index.html`: página e textos.
* `assets/styles.css`: visual responsivo, com impressão do cofre bloqueada.
* `assets/core.js`: criptografia e regras testáveis.
* `assets/app.js`: telas, sessão na memória e localStorage do envelope cifrado.
* `tests/test.js`: testes em Node.
* `docs/arquitetura.md`: decisões e limites.

## Contato

Eu atendo por texto no WhatsApp: https://wa.me/5512996262600

Luduranoficiall. CNPJ MEI 65.222.435/0001-26.
