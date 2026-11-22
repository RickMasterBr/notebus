/**
 * Roteiro embutido na build (v1-e2-34, ideia 313).
 * Build final da V1-E2 (S-330). Voltar para `null` depois do teste.
 */
export const ROTEIRO_DA_BUILD: unknown = {
  "build": "b1be3af+roteiro",
  "etapa": "V1-E2 fechamento",
  "passos": [
    {
      "id": "P0",
      "grupo": "Parte A (relógio de teste pode ficar ligado)",
      "onde": "Ajustes › “Versão”",
      "fazer": "Ler o código da build que o app mostra e anotar. Depois tocar em “Exportar backup”.",
      "esperado": "O código bate com o que eu te passar; o backup é exportado. Faça isto antes de testar o resto."
    },
    {
      "id": "P1",
      "grupo": "Parte A (relógio de teste pode ficar ligado)",
      "onde": "Início, logo depois de instalar a build sobre os dados atuais",
      "fazer": "Abrir o app e esperar carregar; abrir “Registros” e Ajustes.",
      "esperado": "Os dados de antes estão lá; nenhuma tela abre em branco. (A build cria uma tabela nova no banco na primeira abertura.)"
    },
    {
      "id": "P2",
      "grupo": "Parte A (relógio de teste pode ficar ligado)",
      "onde": "Ajustes › “Linhas e pontos” › tocar numa linha",
      "fazer": "Arrastar a alça da gaveta da linha para cima e para baixo.",
      "esperado": "Abre no tamanho médio, com o mapa acima e as paragens na cor da linha; no pequeno sobra só o cabeçalho; no grande a lista rola até a última paragem acima da borda. Não há ✕ no cabeçalho; o ✕ está na alça."
    },
    {
      "id": "P3",
      "grupo": "Parte A (relógio de teste pode ficar ligado)",
      "onde": "Início › Busca › grupo “Por linha” › tocar numa linha",
      "fazer": "Abrir a linha e conferir o tamanho em que abre.",
      "esperado": "A mesma gaveta de linha, abrindo no médio."
    },
    {
      "id": "P4",
      "grupo": "Parte A (relógio de teste pode ficar ligado)",
      "onde": "Início, com uma viagem aberta (Registrar › escolher uma linha), depois Ajustes › “Linhas e pontos” › uma linha",
      "fazer": "Abrir a gaveta da linha no tamanho médio.",
      "esperado": "A pílula ou bolinha da viagem continua visível. Se sumir, anote; ainda não é defeito confirmado. Sem viagem aberta: Não deu."
    },
    {
      "id": "P5",
      "grupo": "Parte A (relógio de teste pode ficar ligado)",
      "onde": "Cada tela abaixo, rolando até o último item: “Feriado” (Ajustes › “Feriados”); “Exceção por data” (Ajustes › “Exceções” › “+ Exceção”); “Exceções passadas” (Ajustes › “Exceções”); “Repetir” (Ajustes › “Avisos ligados” › tocar num aviso, só se houver aviso ligado); “Escolher onde descer” (cartão “Em viagem” › Tela de viagem, só com viagem aberta)",
      "fazer": "Abrir a tela e rolar até o fim.",
      "esperado": "O último item fica acima do indicador de início do iPhone, sem faixa cinza embaixo. Tela sem a condição: marque Não deu e diga qual."
    },
    {
      "id": "P6",
      "grupo": "Parte A (relógio de teste pode ficar ligado)",
      "onde": "Cada tela abaixo, rolando do topo ao fim: “Registrar embarque” (Início › “Registrar”); “Editar ponto” (Ponto › “Editar ponto”); “Opção” (Ir para › “Adicionar opção (ônibus ou a pé)”); “Registros”; Tela de viagem “Em viagem” (cartão “Em viagem”)",
      "fazer": "Abrir, rolar até o fim e voltar ao topo.",
      "esperado": "Sem faixa cinza no pé da tela; Registros e Tela de viagem rolam como antes."
    },
    {
      "id": "P7",
      "grupo": "Parte A (relógio de teste pode ficar ligado)",
      "onde": "“Registros” › “Para conferir” › viagem sem descida (só se já existir uma; senão Não deu) › “Onde você desceu?”",
      "fazer": "Abrir a tela e olhar a lista de paragens.",
      "esperado": "Trilho contínuo, sem corte entre as paragens, com bolinhas vazadas, igual à linha do tempo da Tela de viagem."
    },
    {
      "id": "P8",
      "grupo": "Parte A (relógio de teste pode ficar ligado)",
      "onde": "Cartão “Em viagem” › Tela de viagem (viagem aberta); depois trocar o tema claro/escuro do iPhone",
      "fazer": "Olhar a barra de progresso no topo e a linha do tempo, nos dois temas.",
      "esperado": "A barra é um trilho mais grosso e mais claro, visível nos dois temas, e não parece um divisor; a linha do tempo é contínua, com bolinhas vazadas."
    },
    {
      "id": "P9",
      "grupo": "Parte A (relógio de teste pode ficar ligado)",
      "onde": "Início › cartão “Em viagem” › “Desci aqui”",
      "fazer": "Tocar em “Desci aqui”.",
      "esperado": "Aparece a mensagem de viagem concluída com os minutos, o iPhone vibra, a tela fecha sozinha; a viagem sai do cartão e aparece em Registros."
    },
    {
      "id": "P10",
      "grupo": "Parte A (relógio de teste pode ficar ligado)",
      "onde": "Início › “Registrar” › tocar numa linha",
      "fazer": "Registrar o embarque e tocar em “Desfazer”.",
      "esperado": "Aparece “Embarque registrado” com Desfazer; Desfazer apaga o embarque."
    },
    {
      "id": "P11",
      "grupo": "Parte A (relógio de teste pode ficar ligado)",
      "onde": "Início › Busca › tocar num ponto › Ir para",
      "fazer": "Abrir o Ponto, depois Ir para, e fechar cada um.",
      "esperado": "As duas folhas abrem e fecham como antes."
    },
    {
      "id": "P12",
      "grupo": "Parte A (relógio de teste pode ficar ligado)",
      "onde": "“Registros” › cartão de viagem com o botão “Conferir” (só se existir; senão Não deu)",
      "fazer": "Tocar em “Conferir”.",
      "esperado": "Abre “Conferir registro” sem tela em branco nem faixa cinza no pé."
    },
    {
      "id": "P13",
      "grupo": "Parte A (relógio de teste pode ficar ligado)",
      "onde": "Ajustes › “Linhas e pontos” › botão de nova linha; Ajustes › “Lugares” › um lugar › um trajeto",
      "fazer": "Abrir cada tela e rolar até o fim.",
      "esperado": "Nova linha, Lugar e Trajeto abrem sem tela em branco e sem faixa cinza no pé."
    },
    {
      "id": "P14",
      "grupo": "Parte A (relógio de teste pode ficar ligado)",
      "onde": "Ajustes › linha da rede ativa (MOBILIS Leiria · dados de …)",
      "fazer": "Tocar na linha.",
      "esperado": "Abre “Rede” sem tela em branco; fecha ao voltar."
    },
    {
      "id": "R1",
      "grupo": "Roteiro no aparelho",
      "onde": "Ajustes, no fim do grupo de dados, depois da linha “Versão”",
      "fazer": "Tocar em “Roteiro desta build”.",
      "esperado": "O Roteiro abre com o cabeçalho da build e o resumo de passos feitos e falhas; os passos aparecem agrupados."
    },
    {
      "id": "R2",
      "grupo": "Roteiro no aparelho",
      "onde": "Roteiro › qualquer passo",
      "fazer": "Abrir um passo, tocar em “Passou” e depois em “Falhou” num outro, escrevendo o que aconteceu, e tocar em “Guardar”.",
      "esperado": "O resumo de feitos e de falhas muda a cada resposta; ao fechar e reabrir o Roteiro, as respostas continuam guardadas."
    },
    {
      "id": "R3",
      "grupo": "Roteiro no aparelho",
      "onde": "Roteiro",
      "fazer": "Tocar em “Exportar resultado” no fim do teste.",
      "esperado": "O iPhone abre o compartilhamento com o arquivo do resultado; mande esse arquivo para mim."
    },
    {
      "id": "D1",
      "grupo": "Diagnóstico da Início (esta build tem a faixa de diagnóstico)",
      "onde": "Início, abrindo o app a frio",
      "fazer": "Subir e descer a gaveta da Início 2 vezes e tirar um print da faixa de diagnóstico.",
      "esperado": "A faixa mostra uma linha 'home onChange idx=' com um número a cada encaixe da gaveta."
    },
    {
      "id": "D2",
      "grupo": "Diagnóstico da Início (esta build tem a faixa de diagnóstico)",
      "onde": "Ajustes › “Lugares” › voltar com o gesto da borda esquerda; repetir 3 vezes",
      "fazer": "Depois de cada volta, olhar a Início sem tocar em nada por 15 segundos.",
      "esperado": "A gaveta da Início aparece de novo. Se NÃO aparecer: não toque em nada, espere 15 segundos, tire print e grave um vídeo da faixa. As linhas 'home volta200ms' até 'home volta15000ms' têm pos, idx e box y/h. Esta build não conserta; só mede."
    },
    {
      "id": "D3",
      "grupo": "Diagnóstico da Início (esta build tem a faixa de diagnóstico)",
      "onde": "Abrir uma notificação de aviso de fora do app (se houver) e voltar para a Início",
      "fazer": "Olhar a Início por 15 segundos, sem tocar.",
      "esperado": "A gaveta da Início aparece. Se sumir, o mesmo print e vídeo da faixa do D2. Sem notificação: Não deu."
    },
    {
      "id": "B1",
      "grupo": "Parte B (de dia, relógio de teste desligado)",
      "onde": "Ajustes › “Avisos ligados” › “Enviar aviso de teste em 1 minuto”",
      "fazer": "Esperar 1 minuto e, na notificação, tocar em “Registrar embarque” com o app aberto.",
      "esperado": "O embarque é gravado com Desfazer disponível; a descida não vem escolhida (decisão pendente de aceite)."
    },
    {
      "id": "B2",
      "grupo": "Parte B (de dia, relógio de teste desligado)",
      "onde": "Ir para, numa opção que tenha ponto de descida, com “Avisar para sair” ligado para um ônibus com pelo menos 3 min de folga",
      "fazer": "Esperar o aviso e tocar em “Registrar embarque” com o app aberto. Use um aviso criado depois desta build.",
      "esperado": "O cartão “Em viagem” mostra a chegada na paragem da opção e a Tela de viagem já traz a descida escolhida."
    },
    {
      "id": "B3",
      "grupo": "Parte B (de dia, relógio de teste desligado)",
      "onde": "Mesmo aviso do B2, com o app fechado",
      "fazer": "Tocar em “Registrar embarque” na notificação e depois abrir o app. Anote quanto demorou para abrir.",
      "esperado": "O embarque é gravado e, ao abrir, a descida da opção está escolhida."
    },
    {
      "id": "B4",
      "grupo": "Parte B (de dia, relógio de teste desligado)",
      "onde": "Início, com a localização ligada e um ponto cadastrado a até 150 m (senão Não deu)",
      "fazer": "Deixar o app aberto por mais de 2 minutos e voltar à Início.",
      "esperado": "A seção “Perto de você” continua com cartões. Com a faixa: 'perto posicao idade=' volta a números pequenos a cada minuto."
    },
    {
      "id": "B5",
      "grupo": "Parte B (de dia, relógio de teste desligado)",
      "onde": "Tela de viagem com viagem aberta",
      "fazer": "Olhar a barra em dois momentos, com alguns minutos entre eles.",
      "esperado": "O trecho roxo avança sobre o trilho claro."
    },
    {
      "id": "V1",
      "grupo": "VoiceOver",
      "onde": "Ajustes › “Linhas e pontos” › uma linha, com o VoiceOver ligado",
      "fazer": "Focar a alça da gaveta e deslizar para cima e para baixo.",
      "esperado": "Lê 'Tamanho da folha' com o valor atual (médio); para cima vira grande, para baixo vira pequeno."
    },
    {
      "id": "V2",
      "grupo": "VoiceOver",
      "onde": "Mesma gaveta",
      "fazer": "Focar o botão “Fechar” da alça e ativar.",
      "esperado": "A gaveta fecha."
    }
  ]
};
