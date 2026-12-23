/**
 * Catálogo pt-BR (RNF-06): texto de tela vem daqui, nunca escrito no componente.
 * Fonte: docs/ux/4.6-conteudo-e-a11y.md §3 (chave `tela.elemento[.variante]`, placeholders `{{x}}`).
 */
export const ptBR = {
  "common.close": "Fechar",
  "common.loading": "Carregando",
  "common.confidence.high": "alta",
  "common.confidence.medium": "média",
  "common.confidence.low": "baixa",
  "common.confidence.estimated": "estimado",
  "common.today": "Hoje",
  "common.line.a11y": "Linha {{line}}",
  "common.list.and": "e",
  "common.weekday.0": "domingo",
  "common.weekday.1": "segunda",
  "common.weekday.2": "terça",
  "common.weekday.3": "quarta",
  "common.weekday.4": "quinta",
  "common.weekday.5": "sexta",
  "common.weekday.6": "sábado",
  "common.weekday.short.0": "dom",
  "common.weekday.short.1": "seg",
  "common.weekday.short.2": "ter",
  "common.weekday.short.3": "qua",
  "common.weekday.short.4": "qui",
  "common.weekday.short.5": "sex",
  "common.weekday.short.6": "sáb",
  "common.month.1": "janeiro",
  "common.month.2": "fevereiro",
  "common.month.3": "março",
  "common.month.4": "abril",
  "common.month.5": "maio",
  "common.month.6": "junho",
  "common.month.7": "julho",
  "common.month.8": "agosto",
  "common.month.9": "setembro",
  "common.month.10": "outubro",
  "common.month.11": "novembro",
  "common.month.12": "dezembro",
  "common.day_type.weekday": "dia útil",
  "common.day_type.saturday": "Sábado",
  "common.day_type.sunday_holiday": "Domingo/feriado",
  "first_run.tagline": "Seu caderno de horários de ônibus. Aprende o horário real com o que você anota.",
  "first_run.question": "Como você quer começar?",
  "first_run.import_mobilis": "Importar MOBILIS Leiria",
  "first_run.recommended": "Recomendado",
  "first_run.import_mobilis.detail": "{{count}} linhas com os horários oficiais de {{date}}. Tudo editável.",
  "first_run.start_empty": "Começar do zero",
  "first_run.start_empty.detail": "Você cadastra só os seus pontos e linhas.",
  "first_run.privacy": "Seus dados ficam só neste aparelho.",
  "first_run.importing": "Importando {{count}} linhas…",
  "first_run.import_invalid": "Não foi possível importar. O arquivo não está no formato esperado.",
  "first_run.import_failed": "Não foi possível importar. Nada foi alterado. Tente de novo.",
  "first_run.start_failed": "Não foi possível começar. Nada foi alterado. Tente de novo.", // provisório
  "search.group.stops": "Pontos",
  "search.group.lines": "Linhas", // provisório
  "search.group.by_line": "Por linha", // provisório
  "search.group.recent": "Recentes",
  "search.empty.prompt": "Busque um ponto pelo nome, apelido ou número, ou uma linha pelo número", // provisório
  "search.empty.no_results": "Nada encontrado para “{{term}}”",
  "search.clear.a11y": "Limpar busca",
  "search.result.stop.a11y": "{{name}}, linhas {{lines}}",
  "search.result.alias": "apelido: {{alias}}", // provisório
  "search.result.line.a11y": "Linha {{code}}, {{name}}", // provisório
  "sheet.handle.a11y": "Tamanho da folha",
  "sheet.detent.small": "pequeno",
  "sheet.detent.medium": "médio",
  "sheet.detent.large": "grande",
  "home.search_placeholder": "Buscar ponto, linha ou lugar",
  "home.section.nearby": "Perto de você",
  "home.stop_card.eta_label": "no ponto às",
  "home.stop_card.bus_eta": "ônibus ~{{time}} · {{range}}",
  "home.stop_card.a11y.destination": "para {{destination}}",
  "home.stop_card.a11y.next_bus": "próximo às {{time}}",
  "home.stop_card.a11y.be_at": "esteja no ponto às {{time}}",
  "sheet_stop.line_direction": "→ {{destination}}",
  "sheet_stop.no_service.sunday_holiday": "Não circula aos domingos e feriados",
  "sheet_stop.no_service.weekdays_only": "Só circula em dias úteis",
  "sheet_stop.no_service.season": "não circula em {{months}}",
  "sheet_stop.no_service.date_off": "Não circula neste dia",
  "sheet_stop.next_day": "próximo: {{weekday}}, {{time}}",
  "sheet_stop.no_service.no_table": "Sem horário para este tipo de dia",
  "sheet_stop.may_pass_now": "Pode passar a qualquer momento, até {{time}}",
  "sheet_stop.end_of_route": "fim do percurso · não embarque",
  "sheet_stop.end_of_route_short": "(fim do percurso)",
  "sheet_stop.a11y.passage": "passagem {{number}}",
  "sheet_stop.a11y.came_from": "veio {{origin}}",
  "sheet_stop.a11y.at": "às {{time}}",
  "sheet_stop.a11y.range": "faixa {{start}} a {{end}}",
  "terminal.filter.all_lines": "Todas",
  "terminal.filter.line_only.a11y": "Só a linha {{line}}",
  "terminal.trip.starts_here": "começa aqui · {{place}} {{time}}",
  "terminal.trip.second_pass": "2ª passagem · veio {{origin}}",
  "terminal.trip.nth_pass": "{{ordinal}} passagem · veio {{origin}}",
  "terminal.trip.ends_here": "Termina aqui",
  "terminal_detail.title": "Daqui para a frente",
  "terminal_detail.context": "viagem das {{time}} · {{place}}, {{pass_ordinal}} passagem",
  "terminal_detail.you_are_here": "você",
  "terminal_detail.boarding_here": "embarque",
  "terminal_detail.return_here": "↺ volta aqui · fim",
  "terminal_detail.gap": "+ {{count}} paragens",
  "terminal_detail.footnote": "Entre os pontos de controle, horário interpolado.",
  // Q-72 (provisórias, a aprovar): a 4.6 só tem a frase inteira "…volta ao Terminal às {{time}}", com o nome do ponto
  // de exemplo, e não cobre ponto que a viagem passa uma vez só, volta no meio da viagem, ponto de controle na leitura
  // do VoiceOver nem a dica da linha do Ponto.
  "terminal_detail.narrative_going": "**Está indo** para {{places}}.",
  "terminal_detail.narrative_return": "Depois **volta aqui às {{time}}**.",
  "terminal_detail.places_last": "{{rest}} e {{last}}",
  "terminal_detail.context_single": "viagem das {{time}} · {{place}}",
  "terminal_detail.return_here_mid": "↺ volta aqui",
  "terminal_detail.a11y.timepoint": "ponto de controle",
  "sheet_stop.a11y.open_ahead": "toque para ver o caminho",
  "home.empty.title": "Comece pelo ponto onde você pega o ônibus",
  "home.empty.body": "Cadastre o ponto e as linhas que passam nele. O horário vem do que você anotar.",
  "home.empty.action": "Cadastrar meu ponto",
  "migration.failed": "Não foi possível atualizar os dados; nada foi perdido.",
  "settings.title": "Ajustes",
  "settings.version": "Versão",
  "test_clock.banner": "Relógio de teste: {{when}} · toque para desligar",
  "test_clock.banner.a11y": "Relógio de teste ligado, {{when}}, toque para desligar",
  "test_clock.date": "{{weekday}} {{date}}",
  "test_clock.day": "Dia",
  "test_clock.hour": "Hora",
  "test_clock.minute": "Minuto",
  "test_clock.step.more": "{{unit}}, mais",
  "test_clock.step.less": "{{unit}}, menos",
  "test_clock.turn_on": "Ligar",
  "toast.save_failed.title": "Não foi possível gravar",
  // E-03 bloco 2. Textos da 4.6 (aprovados): home.register_button*, home.trip.*, sheet_board.*, sheet_alight.*,
  // sheet_stop.register_here, toast.*, search.recent.clear* (D-143).
  "common.now": "agora",
  "home.register_button": "Registrar",
  "home.register_button.a11y": "Registrar embarque",
  "home.trip.title": "Em viagem → {{destination}}",
  // texto da ideia 70 (era provisório, Q-88)
  "trip_card.unmatched": "Esse embarque não bate com a tabela",
  "home.trip.subtitle": "embarcou {{time}} · {{stop_name}}",
  "home.trip.alight_button": "Desci aqui",
  "home.trip.dismiss_button": "Dispensar",
  "sheet_board.title": "Registrar embarque",
  "sheet_board.change_button": "Trocar",
  "sheet_board.change_stop.a11y": "Trocar o ponto",
  "sheet_board.line_prompt": "Qual linha você pegou?",
  "sheet_board.expected": "esperado ~{{time}} · {{relative}}",
  "sheet_board.time_note": "Hora do registro: {{time}} (agora). Dá para ajustar depois, no aviso.",
  "sheet_alight.title": "Onde você desceu?",
  "sheet_alight.trip_ref": "viagem das {{board_time}} · agora {{now}}",
  "sheet_alight.sort_hint": "Mais provável agora primeiro",
  "sheet_alight.stop.subtitle": "esperado {{time}} · ID {{id}}",
  "sheet_stop.register_here": "Registrar aqui",
  "notif.title": "Saia agora",
  "notif.body": "Linha {{line}} às ~{{time}} na {{stop_name}}. Esteja lá às {{arrive_time}}.",
  "notif.action.board": "Registrar embarque",
  "notif.action.snooze": "Adiar 5 min",
  "notif.action.dismiss": "Dispensar",
  "notif.snoozed": "Novo aviso às {{time}}",
  "notif.snoozed_body": "Assim você chega ao ponto depois das {{stop_time}}",
  "notif.renew": "Abra o NoteBus para renovar os avisos", // provisório
  "notif.test.title": "Aviso de teste", // provisório
  "toast.board.title": "Embarque registrado",
  "toast.board.body": "Linha {{line}} · {{stop_name}} · {{time}}",
  "toast.alight.title": "Desembarque registrado",
  "toast.alight.body": "{{stop_name}} · {{time}} · viagem de {{minutes}} min",
  "toast.undo_done.title": "Registro desfeito",
  "toast.undo_board.body": "O embarque das {{time}} foi apagado",
  "toast.undo_alight.body": "Você continua em viagem",
  "toast.trip_dismissed.title": "Viagem dispensada",
  "toast.trip_dismissed.body": "A descida não foi registrada",
  "toast.action.undo": "Desfazer",
  "toast.action.retry": "Tentar de novo",
  "toast.save_failed.body": "O registro não foi salvo.",
  "toast.recents_cleared.title": "Recentes limpos",
  "search.recent.clear": "Limpar",
  "search.recent.clear.a11y": "Limpar recentes",
  // Q-83 (provisórias, a aprovar): a 4.5, o canvas e a 4.6 não têm o "Não embarquei" do cartão Em viagem (D-073).
  "home.trip.not_boarded_button": "Não embarquei",
  "toast.not_boarded.title": "Virou “vi passar”",
  "toast.not_boarded.body": "Linha {{line}} · {{stop_name}} · {{time}}",
  "toast.undo_not_boarded.body": "Voltou para embarque",
  // E-03 bloco 2 (provisórias, a aprovar): a 4.6 dá o formato "daqui a N min" (§4) sem chave, não tem "há N min", nem os
  // textos abaixo. Nenhum altera copy aprovada.
  "common.relative.in": "daqui a {{minutes}} min",
  "common.relative.ago": "há {{minutes}} min",
  "common.min": "{{min}}\u00A0min", // provisório
  "common.min_range": "{{min}}–{{max}}\u00A0min", // provisório
  "sheet_board.pick_stop": "Escolher o ponto",
  "sheet_board.pick_stop_hint": "Escolha o ponto onde você está",
  "sheet_board.no_lines": "Nenhuma linha para embarcar neste ponto",
  "sheet_alight.stop.subtitle_no_id": "esperado {{time}}",
  "sheet_alight.pass_ordinal": "{{ordinal}} passagem",
  "sheet_alight.no_stops": "Sem paragens para mostrar",
  "home.trip.a11y.open_list": "Ver as paragens até o fim da viagem",
  "home.trip.a11y.open_trip": "Abre a viagem", // provisório
  "home.trip.title_no_destination": "Em viagem",
  "home.trip.eta.a11y": "chegada prevista {{time}}",
  // V1-E2 (D-457, ideia 308): a pílula da viagem a bordo, no desenho da Jornada. Todas provisórias, a ver no aparelho.
  "trip_pill.line1": "A bordo", // provisório
  "trip_pill.chosen": "{{stop_name}} {{time}}", // provisório
  "trip_pill.next": "próxima: {{stop_name}}", // provisório
  "trip_pill.a11y.chosen": "Jornada. A bordo. Chega por volta de {{time}} em {{stop_name}}", // provisório
  "trip_pill.a11y.next": "Jornada. A bordo. Próxima paragem: {{stop_name}}", // provisório
  "trip_pill.a11y.none": "Jornada. Em viagem", // provisório
  "trip_pill.a11y.hint": "Abre a viagem", // provisório
  // E-03 bloco 3, backup (provisórias, a aprovar): a 4.6 não tem os textos do backup. O lembrete e o toast da importação
  // seguem as frases do plano E-03 §5.4 e §5.5; o resto é novo.
  "settings.export_backup": "Exportar backup",
  "settings.import_backup": "Importar backup",
  "settings.last_backup": "Último backup: {{date}}",
  "settings.never_exported": "Nunca exportado",
  "settings.export_backup.a11y": "Exportar backup. {{last}}",
  "settings.import_backup.hint": "Escolha um arquivo de backup do NoteBus",
  "backup.share_title": "Backup do NoteBus",
  "backup.preview.title": "Importar backup",
  "backup.preview.checking": "Verificando o arquivo…",
  "backup.preview.summary": "Backup de {{date}}, {{records}} registros, {{places}} lugares. MOBILIS {{datasets}}",
  "backup.preview.merge": "Entram {{inserted}}, substituem {{replaced}} mais antigos e ficam {{kept}} do app. Nada é apagado.",
  "backup.preview.orphans": "{{count}} registros apontam para pontos ou linhas que não existem mais. Entram assim mesmo.",
  "backup.preview.import": "Importar",
  "backup.preview.cancel": "Cancelar",
  "backup.preview.error_title": "Este arquivo não pode ser importado",
  "backup.problem.not_json": "O arquivo está incompleto ou não é um backup.",
  "backup.problem.not_backup": "Este arquivo não é um backup do NoteBus.",
  "backup.problem.checksum_mismatch": "O arquivo foi alterado ou está corrompido. Nada foi gravado.",
  "backup.problem.format_newer": "Este backup é de uma versão mais nova do app. Atualize o app.",
  "backup.problem.format_unknown": "O formato deste backup não é conhecido.",
  "backup.problem.counts_mismatch": "O arquivo está incompleto: as contagens não batem.",
  "backup.problem.dataset_missing": "Importe primeiro a MOBILIS {{versions}}.",
  "home.backup_reminder.body": "Seu último backup foi há {{days}} dias.",
  "home.backup_reminder.body_never": "Você ainda não exportou um backup.",
  "home.backup_reminder.export": "Exportar agora",
  "home.backup_reminder.snooze": "Agora não",
  "toast.export_failed.title": "Backup não exportado",
  "toast.export_failed.verify": "O arquivo não passou na conferência.",
  "toast.export_failed.share": "Não foi possível abrir o compartilhar.",
  "toast.export_dismissed.title": "Backup não salvo", // provisório
  "toast.import_done.title": "{{count}} registros restaurados",
  "toast.import_undone.title": "Importação desfeita",
  "toast.import_failed.title": "Backup não importado",
  "toast.import_failed.body": "Nada foi gravado.",
  // E-04 (TL-06, TL-09, Início, 4.6 §3.11)
  "toast.action.adjust": "Ajustar",
  "sheet_verify.title": "Conferir registro",
  "sheet_verify.record": "{{weekday}} {{date}} · {{time}} · {{kind}}",
  "sheet_verify.orphan": "Nenhuma viagem da linha {{line}} costuma passar aqui às {{time}}. Até você conferir, este registro fica fora da estimativa.",
  "sheet_verify.ambiguous": "Duas viagens da linha {{line}} passam aqui perto das {{time}}. Até você conferir, este registro fica fora da estimativa.",
  "sheet_verify.which": "Qual foi?",
  "sheet_verify.trip.late": "A das {{time}}, {{minutes}} min atrasada",
  "sheet_verify.trip.early": "A das {{time}}, {{minutes}} min adiantada",
  "sheet_verify.trip.on_time": "A das {{time}}, na hora",
  "sheet_verify.trip.detail": "→ {{destination}} · sai do {{first_stop}} às {{time}}",
  "sheet_verify.other_line": "Ou foi outra linha?",
  "sheet_verify.ride_hint": "Sua descida em {{stop_name}} às {{time}} bate com esta",
  "sheet_verify.fix_time": "Corrigir a hora",
  "sheet_verify.dont_know": "Não sei",
  "toast.verified.title": "Registro conferido",
  "toast.verified.body": "Linha {{line}} · viagem das {{time}} · entra na estimativa",
  "toast.verified_other_line.body": "Trocado para a linha {{line}} · viagem das {{time}}",
  "toast.dont_know.title": "Fica para depois",
  "toast.dont_know.body": "Fora da estimativa. Está em Registros.",
  "toast.undo_verify.body": "Voltou para conferir",
  "toast.dismiss.a11y": "Fechar aviso", // provisório
  "sheet_record.title": "Registro",
  "sheet_record.field.line": "Linha",
  "sheet_record.field.stop": "Ponto",
  "sheet_record.field.day": "Dia",
  "sheet_record.field.alight": "Descida",
  "sheet_record.alight.none": "ainda em viagem",
  "sheet_record.day.today": "Hoje · {{weekday}} {{date}}",
  "sheet_record.kind.boarded": "Embarquei",
  "sheet_record.kind.passed": "Só vi passar",
  "sheet_record.kind.a11y": "O que aconteceu", // provisório
  "common.kind.boarded.short": "embarquei",
  "sheet_record.time": "Hora",
  "sheet_record.time.exact": "Exata",
  "sheet_record.time.range": "Mais ou menos",
  "sheet_record.precision.a11y": "Precisão da hora", // provisório
  "sheet_record.time.aria": "Hora {{time}}, tocar para escolher",
  "sheet_record.time.yesterday_at": "ontem às {{time}}",
  "sheet_record.adjust.before.aria": "{{count}} minuto(s) antes",
  "sheet_record.adjust.after.aria": "{{count}} minuto(s) depois",
  "sheet_record.range.chip": "± {{minutes}} min",
  "sheet_record.match.auto": "Casa com a viagem das {{trip_time}} · pela tabela passa aqui às {{time}} · você: {{relative}}",
  "sheet_record.relative.late": "{{minutes}} min depois",
  "sheet_record.relative.early": "{{minutes}} min antes",
  "sheet_record.relative.on_time": "na hora",
  "sheet_record.match.orphan": "Nenhuma viagem da linha {{line}} costuma passar aqui às {{time}}. Vai ficar para conferir, fora da estimativa.",
  "sheet_record.match.orphan_range": "Nenhuma viagem da linha {{line}} costuma passar aqui entre {{start}} e {{end}}. Vai ficar para conferir, fora da estimativa.",
  "sheet_record.match.ambiguous": "Duas viagens podem ter sido essa. Vai ficar para conferir.",
  "sheet_record.memory": "Anotei de memória",
  "sheet_record.memory.detail": "Não tenho certeza da hora · pesa menos na estimativa",
  "sheet_record.note": "Nota (opcional)",
  "sheet_record.note.placeholder": "ex.: ônibus lotado",
  "sheet_record.delete": "Apagar registro",
  "toast.record_changed.title": "Registro alterado",
  "toast.record_changed.body": "Linha {{line}} · {{stop_name}} · {{time}}",
  "toast.record_deleted.title": "Registro apagado",
  "toast.record_deleted.body": "Embarque das {{time}} · linha {{line}}",
  "toast.undo_record.body": "Voltou para {{time}}",
  "toast.undo_delete.body": "O embarque voltou",
  "alight_picker.second_pass": "{{ordinal}} passagem · segue para a {{destination}}",
  "common.end_of_route": "fim do percurso",
  "home.pending": "{{count}} registros para conferir",
  "home.pending_review": "{{count}} registros para conferir",
  // Q-91 (textos provisórios para o Rick aprovar ou trocar)
  "toast.record_not_saved.title": "Alteração não gravada", // Q-91
  "sheet_record.problem.before_boarding": "A descida não pode ser antes do embarque", // Q-91
  "sheet_record.problem.position_not_after": "A descida precisa ser depois do embarque, no mesmo percurso", // Q-91
  "sheet_record.problem.pattern_differs": "Embarque e descida precisam ser do mesmo percurso", // Q-91
  "sheet_record.problem.future": "A hora não pode ser no futuro", // Q-91
  "sheet_record.problem.invalid_interval": "O intervalo não pode passar de 30 minutos", // Q-91
  "sheet_record.kind_passed_warning": "Ao trocar para “vi passar”, a descida deste registro será apagada. O Desfazer devolve.", // Q-91
  "sheet_record.day.other": "{{weekday}} {{date}}", // Q-91
  "toast.record_deleted_pair.title": "Embarque e descida apagados", // Q-91
  "common.kind.passed.short": "vi passar", // Q-91
  "common.kind.alighted.short": "desci", // Q-91
  "sheet_verify.problem.alight_conflict": "Este embarque já tem descida: apague a descida antes de trocar de linha", // Q-91
  "trip_card.unmatched_next": "próxima às {{time}}", // Q-91
  "trip_card.unmatched_next_day": "próxima: {{weekday}}, {{time}}", // Q-91
  "home.pending_one": "1 registro para conferir", // Q-91
  // E-04 Bloco 3 (TL-08 Registros, Início, Ontem)
  "common.yesterday": "Ontem",
  "sheet_records.title": "Registros",
  "sheet_records.section.pending": "Para conferir",
  "sheet_records.chip.pending": "para conferir",
  "sheet_records.chip.not_verified": "não conferido",
  "sheet_records.empty.title": "Nenhum registro ainda",
  "sheet_records.empty.action": "Registrar",
  "sheet_records.action.delete": "Apagar",
  "sheet_records.row.a11y": "{{time}}, Linha {{line}}, {{stop}}, {{kind}}{{state}}",
  "sheet_records.row.state_pending": ", para conferir",
  "sheet_records.row.state_not_verified": ", não conferido",
  "home.section.all_records": "Todos os registros",
  "sheet_record.yesterday": "ontem",
  // E-05 Bloco 2 (TL-10 Lugares e trajetos, 4.6 §3.11)
  "common.walking": "A pé",
  "common.save": "Salvar",
  "common.cancel": "Cancelar",
  "common.back": "Voltar",
  "places.title": "Lugares e trajetos",
  "places.order_hint": "A ordem aqui é a dos atalhos na tela inicial",
  "places.routes_to": "{{count}} trajeto(s) até aqui",
  "places.reorder.aria": "Arrastar para reordenar",
  "places.new": "Novo lugar",
  "places.empty": "Nenhum lugar cadastrado",
  "places.reorder.up": "Mover para cima",
  "places.reorder.down": "Mover para baixo",
  "place.field.name": "Nome",
  "place.field.icon": "Ícone",
  "place.field.location": "Localização",
  "place.location.set": "marcada no mapa",
  "place.location.use_now": "Usar minha localização agora",
  "place.location.reason": "O NoteBus usa a sua localização apenas para guardar onde fica este lugar.",
  "place.location.none": "Sem localização definida", // provisório
  "place.location.imprecise": "A posição está imprecisa ({{m}} m). Tente de novo ao ar livre.", // provisório
  "place.location.far": "Fica longe de Leiria. Guardar mesmo assim?", // provisório
  "stop.location_offer.title": "Guardar a localização deste ponto", // provisório
  "stop.location_offer.body": "Você registrou aqui {{count}} vezes, sempre no mesmo lugar.", // provisório
  "stop.location_offer.save": "Guardar", // provisório
  "stop.location_offer.later": "Agora não", // provisório
  "stop.location_offer.saved": "Localização guardada", // provisório
  "stop.location_offer.far": "Fica longe de Leiria. Guardar mesmo assim?", // provisório
  "stop.location_offer.imprecise": "A posição está imprecisa ({{m}} m). Tente de novo ao ar livre.", // provisório
  "stop.location_offer.save.a11y": "Guardar a localização deste ponto", // provisório
  "stop.location_offer.later.a11y": "Agora não guardar a localização deste ponto", // provisório
  "place.shortcut": "Atalho na tela inicial",
  "place.routes_here": "Trajetos até aqui",
  "place.no_routes": "Nenhum trajeto até aqui",
  "place.route.name": "{{origin}} → {{destination}}",
  "place.route.summary": "{{count}} opção(ões) · linha {{line}}",
  "place.new_route": "Novo trajeto até aqui",
  "place.new_route.origin_label": "Origem do novo trajeto:",
  "place.icon.a11y": "Ícone {{name}}",
  "place.icon.default": "padrão",
  "place.goto_button": "Ir para {{destination}}",
  "route.subtitle": "Com o próximo ônibus · agora {{time}}, {{weekday}}",
  "route.option.alight": "Desce: {{stop_name}}",
  "route.option.walks": "{{to}} min até o ponto · {{from}} min a pé depois",
  "route.option.detail": "sair às {{leave}} · desce ~{{arrive}}",
  "route.option.walk_detail": "sair às {{leave}} · chega ~{{arrive}}",
  "route.add_option": "Adicionar opção (ônibus ou a pé)",
  "route.order_hint": "Mesma ordem do “Ir para”: quem chega antes vem primeiro. O mesmo ônibus pode aparecer duas vezes, com descidas diferentes.",
  "route.no_options": "Nenhuma opção cadastrada",
  "option.title": "Opção",
  "option.type.bus": "Ônibus",
  "option.type.a11y": "Tipo de opção",
  "option.field.line": "Linha",
  "option.line.aria": "Linha {{code}}", // provisório
  "option.field.boarding": "Embarque",
  "option.field.alight": "Descida",
  "option.pick_boarding.placeholder": "escolher ponto",
  "option.pick_alight.placeholder": "escolher descida",
  "option.stop.detail": "ID {{id}} · sentido {{destination}}",
  "option.walk_to": "A pé até o embarque",
  "option.walk_from": "A pé depois da descida",
  "option.walk.check": "Confira: mudou a descida",
  "option.walk.range_button": "Faixa",
  "option.walk.no_range_button": "Sem faixa",
  "option.walk.max_label": "Máx",
  "option.walk.minus.aria": "Menos 1 minuto {{target}}",
  "option.walk.plus.aria": "Mais 1 minuto {{target}}",
  "option.walk.max_minus.aria": "Menos 1 minuto máximo {{target}}",
  "option.walk.max_plus.aria": "Mais 1 minuto máximo {{target}}",
  "option.walk.shared_hint": "vale para todos os trajetos com este par",
  "option.walk_minutes": "Tempo a pé (minutos)",
  "option.preview.title": "Com o próximo ônibus",
  "option.preview.detail": "sair às {{leave}} · chega ~{{arrive}} · até {{until}}",
  "option.preview.no_trips_today": "Sem viagem hoje por esta opção", // provisório
  "option.delete": "Apagar opção",
  "toast.option_deleted.title": "Opção apagada", // provisório
  "toast.undo_option_deleted.body": "A opção voltou", // provisório
  "alight_picker.title": "Onde você desce?",
  "alight_picker.subtitle": "Linha {{line}}, depois de {{stop_name}}",
  "alight_picker.times": "Passa, no próximo ônibus",
  "alight_picker.more": "mais {{count}} paragens",
  // E-05 Bloco 3: TL-04 "Ir para X" (4.6 §3.5) e atalhos do Início
  "sheet_goto.title": "Ir para {{destination}}",
  "sheet_goto.context": "de {{origin}} · agora {{time}} · {{weekday}}, {{day_type}}",
  "sheet_goto.leave_at": "sair às",
  "sheet_goto.leave_now": "sair agora",
  "sheet_goto.arrive_label": "chega",
  "sheet_goto.arrive_worst_case": "até {{time}}",
  "sheet_goto.stop_at": "no ponto {{time}} · {{stop_name}}",
  "sheet_goto.walk_time": "{{minutes}} min a pé · desce na porta da {{place}}",
  "sheet_goto.walk_option": "A pé · {{minutes}} min",
  "sheet_goto.auto_update": "Atualiza sozinho a cada minuto",
  "sheet_goto.official_schedule": "horário oficial {{time}} · {{minutes}} min a pé",
  "sheet_goto.origin_label": "de {{origin}}",
  "sheet_goto.origin_change": "Trocar origem",
  "sheet_goto.origin_select_title": "Escolher origem",
  "sheet_goto.no_service_today": "Nenhum serviço hoje",
  "sheet_goto.no_trips_left": "Sem mais viagens hoje",
  "sheet_goto.next_service": "Próximo serviço: {{day}}",
  "sheet_goto.review_route": "Reveja este trajeto",
  "sheet_goto.review_route.body": "Uma opção deste trajeto não existe mais no horário novo. Toque para conferir.",
  "sheet_goto.review_route.a11y": "Reveja este trajeto. Uma opção não existe mais no horário novo. Toque para abrir o trajeto.",
  "sheet_goto.a11y.bus_card": "Sair às {{leave}}, esteja no ponto às {{be_at}}, chega por volta das {{arrive}}, até {{until}}, Linha {{line}}, ponto {{stop}}",
  "sheet_goto.a11y.bus_card_now": "Sair agora, esteja no ponto às {{be_at}}, chega por volta das {{arrive}}, até {{until}}, Linha {{line}}, ponto {{stop}}",
  "sheet_goto.a11y.walk_card": "A pé, sair às {{leave}}, chega por volta das {{arrive}}",
  "home.stop_card.leave_at_neutral": "sair às {{time}} · {{place}}", // provisório
  "home.shortcut.add": "Adicionar",
  "empty_home.dashed_casa": "Casa",
  // E-06 Bloco 3: Aviso de saída
  "sheet_goto.alarm.set_button": "Avisar para sair",
  "sheet_goto.alarm.active_button": "Aviso às {{time}}",
  "toast.alarm_set.title": "Aviso marcado",
  "toast.alarm_set.body": "Saia às {{time}} para a linha {{line}}",
  "toast.alarm_cancelled.title": "Aviso cancelado",
  "toast.alarm_passed.title": "O aviso de hoje já passou", // provisório
  "toast.alarm_passed.body": "Você pode repetir o aviso em outros dias", // provisório
  "alarm.test_clock": "O relógio de teste está ligado: o aviso não é agendado", // provisório
  "toast.alarm_replaced": "Substituiu o aviso das {{time}} nas {{days}}", // provisório
  "alarm.repeat.title": "Repetir", // provisório
  "alarm.repeat.once": "Só hoje", // provisório
  "alarm.repeat.daily": "Todo dia", // provisório
  "alarm.repeat.weekdays": "Seg a sex", // provisório
  "alarm.repeat.weekly": "Toda semana às {{day}}", // provisório
  "alarm.repeat.custom": "Personalizado", // provisório
  "alarm.repeat.until": "Até", // provisório
  "alarm.repeat.until_none": "Sem fim", // provisório
  "alarm.repeat.until_date": "Uma data", // provisório
  "alarm.repeat.done": "Pronto", // provisório
  "common.weekday.plural.0": "domingos", // provisório
  "common.weekday.plural.1": "segundas", // provisório
  "common.weekday.plural.2": "terças", // provisório
  "common.weekday.plural.3": "quartas", // provisório
  "common.weekday.plural.4": "quintas", // provisório
  "common.weekday.plural.5": "sextas", // provisório
  "common.weekday.plural.6": "sábados", // provisório
  "common.weekday.full.0": "domingo", // provisório
  "common.weekday.full.1": "segunda-feira", // provisório
  "common.weekday.full.2": "terça-feira", // provisório
  "common.weekday.full.3": "quarta-feira", // provisório
  "common.weekday.full.4": "quinta-feira", // provisório
  "common.weekday.full.5": "sexta-feira", // provisório
  "common.weekday.full.6": "sábado", // provisório
  "alarm.repeat.back": "Atalhos de repetição", // provisório
  "alarm.summary.once": "só hoje", // provisório
  "alarm.summary.daily": "todo dia", // provisório
  "alarm.summary.weekdays": "seg a sex", // provisório
  "alarm.summary.until": "até {{date}}", // provisório
  "alarms.line.leave": "ônibus ~{{time}}", // provisório
  "alarms.title": "Avisos", // provisório
  "alarms.delete": "Apagar", // provisório
  "alarms.undo_failed": "Não foi possível desfazer", // provisório
  "alarms.on_count": "Avisos ligados: {{count}}", // provisório
  "alarms.empty": "Nenhum aviso ligado. Ligue um no cartão de uma opção.", // provisório
  "alarms.edit_hint": "Para mudar o horário de sair, ligue um aviso no cartão correspondente.", // provisório
  "alarms.no_trip": "O ônibus das {{time}} não existe mais desde {{date}}", // provisório
  "alarms.test_button": "Enviar aviso de teste em 1 minuto", // provisório
  "alarms.test_hint": "Neste teste, Registrar embarque grava um embarque de verdade. Use Desfazer na confirmação.", // provisório
  "alarms.test_scheduled": "Aviso de teste agendado para {{time}}", // provisório
  "alarms.test_no_option": "Cadastre uma opção de ônibus primeiro", // provisório
  "alarms.next": "Próximos avisos", // provisório
  "alarms.history": "Histórico", // provisório
  "alarms.history_note": "Sem confirmação quer dizer que o aviso não foi tocado por você: pode ter sido apagado ou pode não ter tocado.", // provisório
  "alarms.focus_row": "Modo Foco", // provisório
  "alarm.history.boarded": "Registrou pelo aviso", // provisório
  "alarm.history.snoozed": "Adiado", // provisório
  "alarm.history.dismissed": "Dispensado", // provisório
  "alarm.history.delivered": "Entregue", // provisório
  "alarm.history.unconfirmed": "Sem confirmação", // provisório
  "alarm.history.scheduled": "Agendado", // provisório
  "alarm.history.skipped": "Pulado: {{reason}}", // provisório
  "alarm.history.reason.holiday": "feriado", // provisório
  "alarm.history.reason.override": "exceção de data", // provisório
  "alarm.history.reason.no_trip": "sem a viagem", // provisório
  "alarm.history.reason.season": "fora de temporada", // provisório
  "alarm.intro.title": "Avisar para sair", // provisório
  "alarm.intro.reason": "O NoteBus avisa a hora de sair para o seu ônibus, mesmo sem internet.", // provisório
  "alarm.intro.continue": "Continuar", // provisório
  "alarm.intro.later": "Agora não", // provisório
  "alarm.denied.title": "Avisos desativados", // provisório
  "alarm.denied.body": "Para receber o aviso de saída, ative as notificações do NoteBus nos Ajustes do iPhone.", // provisório
  "alarm.denied.open": "Abrir Ajustes do iPhone", // provisório
  "alarm.focus.title": "Modo Foco", // provisório
  "alarm.focus.body": "Com um modo Foco ativado no iPhone, os avisos podem ser silenciados e não aparecer na tela.", // provisório
  "alarm.focus.step1": "Abra os Ajustes do iPhone", // provisório
  "alarm.focus.step2": "Toque em Foco e escolha o seu Foco ativo", // provisório
  "alarm.focus.step3": "Toque em Apps", // provisório
  "alarm.focus.step4": "Adicione o NoteBus à lista de permitidos", // provisório
  "alarm.focus.done": "Entendi", // provisório
  "map.locate.a11y": "Onde estou", // provisório
  "map.permission_denied": "A localização está desligada para o NoteBus. Ligue em Ajustes do iPhone.", // provisório
  "map.no_fix": "Ainda sem sinal de localização. Tente de novo em instantes.", // provisório
  "offline_map.offer": "Baixar o mapa de Leiria para usar sem internet (cerca de {{mb}} MB). Use o Wi-Fi.", // provisório
  "offline_map.button.download": "Baixar", // provisório
  "offline_map.button.snooze": "Agora não", // provisório
  "offline_map.button.retry": "Tentar de novo", // provisório
  "offline_map.downloading": "Baixando o mapa de Leiria… {{percent}}%", // provisório
  "offline_map.error": "Não foi possível baixar o mapa. Confira a internet e tente de novo.", // provisório
  "offline_map.ready_toast": "Mapa de Leiria pronto para usar sem internet.", // provisório
  "offline_map.button.download.a11y": "Baixar o mapa de Leiria", // provisório
  "offline_map.button.snooze.a11y": "Agora não baixar o mapa", // provisório
  "offline_map.button.retry.a11y": "Tentar baixar o mapa de novo", // provisório
  "settings.offline_map.title": "Mapa sem internet", // provisório
  "settings.offline_map.not_downloaded": "Não baixado", // provisório
  "settings.offline_map.downloading": "Baixando… {{percent}}%", // provisório
  "settings.offline_map.ready": "Pronto, {{mb}} MB", // provisório
  "settings.offline_map.failed": "Falhou", // provisório
  "settings.offline_map.alert.title": "Mapa sem internet", // provisório
  "settings.offline_map.alert.download": "Baixar", // provisório
  "settings.offline_map.alert.download_again": "Baixar de novo", // provisório
  "settings.offline_map.alert.delete": "Apagar", // provisório
  "settings.offline_map.alert.cancel_download": "Cancelar download", // provisório
  "settings.offline_map.a11y": "Mapa sem internet. {{estado}}", // provisório
  // E-07 Bloco 7b: Marcar no mapa
  "map_pick.open": "Marcar no mapa", // provisório
  "map_pick.open.place.a11y": "Marcar no mapa onde fica este lugar", // provisório
  "map_pick.open.stop.a11y": "Marcar no mapa onde fica este ponto", // provisório
  "map_pick.hint": "Toque onde fica", // provisório
  "map_pick.confirm": "Confirmar", // provisório
  "map_pick.confirm.a11y": "Confirmar a posição marcada", // provisório
  "map_pick.confirm.needs_tap.a11y": "Toque no mapa para escolher a posição antes de confirmar", // provisório
  "map_pick.cancel.a11y": "Cancelar sem marcar", // provisório
  "map_pick.unavailable": "Não foi possível abrir o mapa. Confira a internet ou baixe o mapa em Ajustes.", // provisório
  // E-08 Bloco 1b: Ajustes (TL-12)
  "settings.section.general": "Geral", // provisório
  "settings.section.days": "Dias", // provisório
  "settings.section.holidays": "Feriados", // provisório
  "settings.section.alerts": "Avisos", // provisório
  "settings.section.map": "Mapa", // provisório
  "settings.section.data": "Dados", // provisório
  "settings.section.network": "Rede", // provisório
  "settings.section.about": "Sobre", // provisório
  "settings.margin.title": "Margem para chegar ao ponto", // provisório
  "settings.margin.value": "{{n}} min", // provisório
  "settings.margin.a11y": "Margem para chegar ao ponto, {{n}} minutos", // provisório
  "settings.margin.less": "Diminuir margem", // provisório
  "settings.margin.more": "Aumentar margem", // provisório
  "settings.margin.hint": "O app manda você estar no ponto este tempo antes do ônibus.", // provisório
  "settings.day.weekday": "Dia útil", // provisório
  "settings.day.saturday": "Sábado", // provisório
  "settings.day.sunday_holiday": "Domingo e feriado", // provisório
  "settings.day.trips": "{{n}} viagens", // provisório
  "settings.override.add": "+ Exceção", // provisório
  "settings.override.line": "{{date}} · {{type}}", // provisório
  "settings.override.past": "Passadas ({{n}})", // provisório
  "settings.holiday.national": "Feriados nacionais: automático", // provisório
  "settings.holiday.municipal": "Incluir feriados municipais", // provisório
  "settings.holiday.add": "+ Feriado", // provisório
  "settings.holiday.line_every_year": "{{name}} · {{date}} · todo ano", // provisório
  "settings.holiday.line_once": "{{name}} · {{date}}", // provisório
  "settings.holiday.official_note": "da MOBILIS", // provisório
  "settings.alarms.allow": "Permitir avisos de saída", // provisório
  "settings.alarms.off_hint": "Desligado: nenhum aviso toca. Os avisos continuam guardados.", // provisório
  "settings.alarms.test_off": "Avisos desligados em Ajustes", // provisório
  "settings.backup.never": "Você ainda não exportou um backup", // provisório
  "settings.backup.today": "Último backup hoje", // provisório
  "settings.backup.yesterday": "Último backup ontem", // provisório
  "settings.backup.days_ago": "Último backup há {{n}} dias", // provisório
  "settings.network.line": "MOBILIS Leiria · dados de {{version}} · vigência desde {{from}}", // provisório
  "override.title": "Exceção por data", // provisório
  "override.date": "Data", // provisório
  "override.works_as": "Funciona como", // provisório
  "override.note": "Nota (opcional)", // provisório
  "override.save": "Salvar", // provisório
  "override.saved": "Exceção salva", // provisório
  "override.replaced": "Substituiu a exceção de {{date}}", // provisório
  "override.deleted": "Exceção apagada", // provisório
  "override.error.date": "Escolha uma data válida", // provisório
  "override.error.generic": "Não foi possível salvar. Tente de novo.", // provisório
  "override.past.title": "Exceções passadas", // provisório
  "override.past.empty": "Nenhuma exceção passada", // provisório
  "declare.button": "Declarar horário", // provisório
  "declare.title": "Declarar horário", // provisório
  "declare.line": "Linha", // provisório
  "declare.line.option.a11y": "Escolher a linha {{line}}", // provisório
  "declare.time": "Hora", // provisório
  "declare.time.placeholder": "Escolher a hora", // provisório
  "declare.time.a11y": "Hora: {{time}}", // provisório
  "declare.time.a11y_empty": "Hora: nenhuma escolhida", // provisório
  "declare.passage": "Passagem", // provisório
  "declare.passage.nth": "{{n}}ª", // provisório
  "declare.passage.position": "posição {{n}}", // provisório
  "declare.passage.option.a11y": "Passagem: {{label}}", // provisório
  "declare.day_types": "Tipos de dia", // provisório
  "declare.day_type.a11y": "Tipo de dia: {{day}}", // provisório
  "declare.night_hint": "Madrugada vale como o fim do dia anterior.", // provisório
  "declare.partial_hint": "Este horário vale só neste ponto.", // provisório
  "declare.seal": "declarado", // provisório
  "declare.toast.simple": "Horário declarado", // provisório
  "declare.toast.replaces_official": "Horário declarado (substitui {{time}} da MOBILIS)", // provisório
  "declare.toast.replaces_declared": "Horário declarado (substitui {{time}} que você declarou)", // provisório
  "declare.toast.updated_created": "Atualizou a viagem de {{updated}} e criou uma nova para {{created}}", // provisório
  "declare.toast.also": "Vale também para {{days}}.", // provisório
  "declare.remove.title": "Declarados neste ponto", // provisório
  "declare.remove.button": "Remover", // provisório
  "declare.remove.a11y": "Remover o horário declarado das {{time}} da linha {{line}}", // provisório
  "declare.toast.removed": "Horário removido", // provisório
  "declare.toast.removed_official": "Horário removido (volta {{time}} da MOBILIS)", // provisório
  "declare.error.stale": "Os horários mudaram. Confira e tente de novo.", // provisório
  "declare.error.generic": "Não foi possível salvar. Tente de novo.", // provisório
  "holiday.title": "Feriado", // provisório
  "holiday.name": "Nome", // provisório
  "holiday.date": "Data", // provisório
  "holiday.every_year": "Repete todo ano", // provisório
  "holiday.save": "Salvar", // provisório
  "holiday.saved": "Feriado salvo", // provisório
  "holiday.deleted": "Feriado apagado", // provisório
  "holiday.error.name": "Escreva o nome do feriado", // provisório
  "holiday.error.date": "Escolha uma data válida", // provisório
  "holiday.error.official": "Este feriado vem da MOBILIS. Desligue \"Incluir feriados municipais\" para não usá-lo.", // provisório
  "network.title": "Rede", // provisório
  "network.file": "Arquivo", // provisório
  "network.version": "Versão", // provisório
  "network.imported_at": "Importado em", // provisório
  "network.checksum": "Checksum", // provisório
  "network.valid_from": "Vigência desde", // provisório
  "network.unknown": "Indisponível", // provisório
  "settings.network.row": "Linhas e pontos", // provisório
  "net.title": "Linhas e pontos", // provisório
  "net.section.lines": "Linhas", // provisório
  "net.section.stops": "Pontos", // provisório
  "net.line.patterns_one": "1 percurso", // provisório
  "net.line.patterns_other": "{{n}} percursos", // provisório
  "net.line.a11y": "Linha {{code}}, {{name}}, {{patterns}}", // provisório
  "net.stop.a11y": "Ponto {{name}}", // provisório
  "net.stop.id": "ID {{id}}", // provisório
  "net.stop.aliases": "Também: {{list}}", // provisório
  "net.official": "MOBILIS", // provisório
  "net.default_name": "MOBILIS Leiria", // provisório
  "net.empty.lines": "Nenhuma linha ainda. Cadastre a linha que passa no seu ponto.", // provisório
  "net.empty.stops": "Nenhum ponto ainda. Comece pelo ponto onde você pega o ônibus.", // provisório
  "net.stops.search_placeholder": "Buscar ponto", // provisório
  "net.stops.no_match": "Nenhum ponto encontrado", // provisório
  "net.stops.page_prev": "Anterior", // provisório
  "net.stops.page_next": "Próxima", // provisório
  "net.stops.page_prev.a11y": "Página anterior de pontos", // provisório
  "net.stops.page_next.a11y": "Próxima página de pontos", // provisório
  "net.stops.range": "{{from}} a {{to}} de {{total}}", // provisório
  "net.empty.line": "Esta linha não existe mais", // provisório
  "net.error": "Não foi possível carregar a rede", // provisório
  "net.pattern.circular": "Circular", // provisório
  "net.pattern.stops_one": "1 paragem", // provisório
  "net.pattern.stops_other": "{{n}} paragens", // provisório
  "net.profile.trips_one": "1 viagem neste tipo de dia", // provisório
  "net.profile.trips_other": "{{n}} viagens neste tipo de dia", // provisório
  "net.pattern.control": "ponto de controle", // provisório
  "net.times.title": "Horários-base", // provisório
  "net.times.valid_from": "Vigência desde {{date}}", // provisório
  "net.times.at": "Horários em {{stop}}", // provisório
  "net.times.empty": "Sem viagens neste tipo de dia", // provisório
  "net.times.partial_note": "{{n}} viagens parciais não passam neste ponto e não aparecem aqui", // provisório
  // E-08 Bloco 3: Editar ponto (Item 5)
  "stop_edit.button": "Editar ponto", // provisório
  "stop_edit.title": "Editar ponto", // provisório
  "stop_edit.name": "Nome", // provisório
  "stop_edit.aliases": "Apelidos", // provisório
  "stop_edit.alias.new": "Novo apelido", // provisório
  "stop_edit.alias.placeholder": "Ex.: shopping", // provisório
  "stop_edit.alias.add": "Adicionar", // provisório
  "stop_edit.alias.remove.a11y": "Remover o apelido {{alias}}", // provisório
  "stop_edit.external_id": "ID externo", // provisório
  "stop_edit.note": "Nota", // provisório
  "stop_edit.location": "Localização", // provisório
  "stop_edit.location.manual": "Marcada por você", // provisório
  "stop_edit.location.suggested": "Sugerida pelo app", // provisório
  "stop_edit.location.official": "Oficial da rede", // provisório
  "stop_edit.location.none": "Sem localização", // provisório
  "stop_edit.toast.saved": "Ponto salvo", // provisório
  "stop_edit.error.name_required": "Dê um nome ao ponto.", // provisório
  "stop_edit.error.too_long": "Texto longo demais.", // provisório
  "stop_edit.error.alias_duplicate": "Este apelido já existe.", // provisório
  "stop_edit.error.alias_same_as_name": "O apelido é igual ao nome.", // provisório
  "stop_edit.error.alias_too_many": "No máximo {{max}} apelidos.", // provisório
  "stop_edit.error.external_id_taken": "Este ID já é do ponto {{name}}", // provisório
  "stop_edit.error.stale": "O ponto mudou. Confira e tente de novo.", // provisório
  "stop_edit.error.generic": "Não foi possível salvar. Tente de novo.", // provisório
  // E-08 Bloco 7: Novo ponto e apagar ponto
  "net.stop.new": "Novo ponto", // provisório
  "stop_new.title": "Novo ponto", // provisório
  "stop_new.saved": "Ponto criado", // provisório
  "stop_new.error.no_network": "A rede ainda não foi carregada. Tente de novo.", // provisório
  "stop_new.location.remove": "Remover localização", // provisório
  "stop_delete.action": "Apagar", // provisório
  "stop_delete.done": "Ponto apagado", // provisório
  "stop_delete.official": "Pontos da MOBILIS não se apagam", // provisório
  "stop_delete.not_found": "Este ponto já não existe", // provisório
  "stop_delete.error": "Não foi possível apagar o ponto. Tente de novo.", // provisório
  "stop_delete.in_use_records_one": "Este ponto tem 1 registro. Apague o registro antes", // provisório
  "stop_delete.in_use_records_other": "Este ponto tem {{n}} registros. Apague os registros antes", // provisório
  "stop_delete.in_use_walks_one": "Este ponto tem 1 tempo a pé. Apague o tempo antes", // provisório
  "stop_delete.in_use_walks_other": "Este ponto tem {{n}} tempos a pé. Apague os tempos antes", // provisório
  "stop_delete.in_use_options_one": "Este ponto tem 1 trajeto. Apague o trajeto antes", // provisório
  "stop_delete.in_use_options_other": "Este ponto tem {{n}} trajetos. Apague os trajetos antes", // provisório
  "stop_delete.in_use_lines_one": "Este ponto tem 1 linha. Apague a linha antes", // provisório
  "stop_delete.in_use_lines_other": "Este ponto tem {{n}} linhas. Apague as linhas antes", // provisório
  // E-08 Bloco 11: Nova linha
  "net.line.new": "Nova linha", // provisório
  "line_create.title": "Nova linha", // provisório
  "line_create.code": "Código", // provisório
  "line_create.name": "Nome da linha", // provisório
  "line_create.color": "Cor", // provisório
  "line_create.pattern": "Percurso", // provisório
  "line_create.pattern_label": "Nome do percurso", // provisório
  "line_create.pattern_label.default": "Ida", // provisório
  "line_create.circular": "Circular", // provisório
  "line_create.stops": "Paragens", // provisório
  "line_create.stops.min_note": "Mínimo de {{min}} paragens", // provisório
  "line_create.stop.add": "Adicionar paragem", // provisório
  "line_create.stop.move_up": "Subir", // provisório
  "line_create.stop.move_down": "Descer", // provisório
  "line_create.stop.remove": "Remover", // provisório
  "line_create.duration": "Duração da viagem, em minutos", // provisório
  "line_create.duration.helper": "Tempo da primeira à última paragem", // provisório
  "line_create.days": "Dias", // provisório
  "line_create.departures_section": "Saídas", // provisório
  "line_create.mode.departures": "Horários avulsos", // provisório
  "line_create.mode.frequency": "A cada X minutos", // provisório
  "line_create.departure.add": "Adicionar horário", // provisório
  "line_create.departure.from": "De", // provisório
  "line_create.departure.to": "Até", // provisório
  "line_create.frequency.headway": "A cada {{n}} min", // provisório
  "line_create.button.save": "Criar linha", // provisório
  "line_create.missing.summary": "Falta: {{items}}", // provisório
  "line_create.missing.code": "código", // provisório
  "line_create.missing.name": "nome", // provisório
  "line_create.missing.stops_min": "{{min}} paragens", // provisório
  "line_create.missing.stops_distinct": "{{min}} paragens diferentes", // provisório
  "line_create.missing.stops_adjacent": "sem a mesma paragem em seguida", // provisório
  "line_create.missing.day_types": "dia", // provisório
  "line_create.missing.times": "horários", // provisório
  "line_create.toast.created": "Linha criada", // provisório
  "line_create.error.stale": "A linha mudou. Confira e tente de novo.", // provisório
  "line_create.error.generic": "Não foi possível criar a linha. Tente de novo.", // provisório
  "line_create.madrugada_hint": "00:00 a 03:59 contam como o fim do dia anterior", // provisório
  "line_create.color.purple": "Roxo", // provisório
  "line_create.color.blue": "Azul", // provisório
  "line_create.color.green": "Verde", // provisório
  "line_create.color.orange": "Laranja", // provisório
  "line_create.color.red": "Vermelho", // provisório
  "line_create.color.pink": "Rosa", // provisório
  "line_create.color.lime": "Lima", // provisório
  "line_create.color.cyan": "Ciano", // provisório
  "line_create.color.a11y": "Cor {{color}}", // provisório
  "line_create.color.selected_a11y": "Cor {{color}}, selecionada", // provisório
  "line_create.refusal.code_required": "Dê um código à linha.", // provisório
  "line_create.refusal.code_too_long": "Código com no máximo {{max}} caracteres.", // provisório
  "line_create.refusal.name_required": "Dê um nome à linha.", // provisório
  "line_create.refusal.name_too_long": "Nome com no máximo {{max}} caracteres.", // provisório
  "line_create.refusal.color_invalid": "Escolha uma cor válida.", // provisório
  "line_create.refusal.pattern_label_required": "Dê um nome ao percurso.", // provisório
  "line_create.refusal.pattern_label_too_long": "Nome do percurso com no máximo {{max}} caracteres.", // provisório
  "line_create.refusal.stops_min": "Escolha pelo menos {{min}} paragens.", // provisório
  "line_create.refusal.stops_distinct": "A linha precisa de pelo menos {{min}} paragens diferentes.", // provisório
  "line_create.refusal.stops_adjacent": "A mesma paragem não pode aparecer duas vezes seguidas.", // provisório
  "line_create.refusal.duration_invalid": "A duração vai de 1 a {{max}} minutos.", // provisório
  "line_create.refusal.day_types_required": "Escolha pelo menos um tipo de dia.", // provisório
  "line_create.refusal.day_type_invalid": "Tipo de dia inválido.", // provisório
  "line_create.refusal.times_required": "Informe os horários.", // provisório
  "line_create.refusal.times_conflict": "Conflito entre horários avulsos e frequência.", // provisório
  "line_create.refusal.times_invalid": "Horário inválido.", // provisório
  "line_create.refusal.ref_position_invalid": "A primeira saída ficaria antes das 00:00.", // provisório
  "line_create.refusal.crosses_cutoff": "Esta faixa passa das 04:00. Crie duas frequências: uma até 03:59 e outra a partir das 04:00.", // provisório
  "line_create.refusal.invalid_headway": "O intervalo tem de ser de pelo menos 1 minuto.", // provisório
  "line_create.refusal.invalid_range": "Confira a hora de início e de fim.", // provisório
  "line_create.refusal.too_many": "No máximo {{max}} saídas por frequência.", // provisório
  "line_create.refusal.duplicate_code": "Já existe uma linha com este código.", // provisório
  "line_create.refusal.unknown_stop": "Um dos pontos não existe mais.", // provisório
  "line_create.refusal.unknown_day_type": "Tipo de dia não reconhecido.", // provisório
  "line_create.refusal.no_network": "A rede ainda não foi carregada. Tente de novo.", // provisório
  "line_create.refusal.invalid": "Não foi possível criar a linha. Confira os dados.", // provisório
  "line_delete.action": "Apagar", // provisório
  "line_delete.done": "Linha apagada", // provisório
  "line_delete.official": "Linhas da MOBILIS não se apagam", // provisório
  "line_delete.not_found": "Esta linha já não existe", // provisório
  "line_delete.error": "Não foi possível apagar a linha. Tente de novo.", // provisório
  "line_delete.in_use_records_one": "Esta linha tem 1 registro. Apague o registro antes", // provisório
  "line_delete.in_use_records_other": "Esta linha tem {{n}} registros. Apague os registros antes", // provisório
  "line_delete.in_use_options_one": "Esta linha tem 1 trajeto. Apague o trajeto antes", // provisório
  "line_delete.in_use_options_other": "Esta linha tem {{n}} trajetos. Apague os trajetos antes", // provisório
  "why.next.to_medium_from_zero": "Com {{n}} anotações, a confiança sobe para média.", // provisório
  "why.next.to_medium": "Com mais {{n}}, a confiança sobe para média.", // provisório
  "why.next.to_medium_one": "Com mais uma, a confiança sobe para média.", // provisório
  "why.next.to_high": "Com {{n}} a mais nos últimos {{days}} dias, a confiança sobe para alta.", // provisório
  "why.next.to_high_one": "Com mais uma nos últimos {{days}} dias, a confiança sobe para alta.", // provisório
  "why.next.to_high_range": "Sobe para alta quando a faixa ficar em até {{minutes}} min.", // provisório
  "why.next.high": "Confiança alta: {{n}} anotações recentes e faixa de {{width}} min.", // provisório
  "why.title": "Por que {{time}}?", // provisório
  "why.entry": "Por que {{time}}?", // provisório
  "why.entry.a11y": "Por que este horário, {{time}}", // provisório
  "why.entry.hint": "Abre como o horário foi calculado", // provisório
  "why.table.label": "Na tabela", // provisório
  "why.table.official": "Horário da MOBILIS neste ponto", // provisório
  "why.table.user_line": "Horário que você cadastrou na linha", // provisório
  "why.table.interpolated": "Calculado pela tabela: {{from}} {{from_time}} → {{to}} {{to_time}}", // provisório
  "why.table.declared": "Horário que você declarou", // provisório
  "why.typical.label": "Costuma passar", // provisório
  "why.typical.none": "Ainda sem anotações: vale a tabela, com {{minutes}} min de folga para cada lado.", // provisório
  "why.count.label": "Anotações", // provisório
  "why.count.level_trip": "desta viagem, em {{day_type}}", // provisório
  "why.count.level_stop": "deste ponto, de outras viagens da linha, em {{day_type}}. Nenhuma desta viagem ainda.", // provisório
  "why.count.level_pattern": "de outros pontos deste percurso, em {{day_type}}. Nenhuma neste ponto ainda.", // provisório
  "why.count.none": "Nenhuma ainda", // provisório
  "why.day_type.weekday": "dias úteis", // provisório
  "why.day_type.saturday": "sábados", // provisório
  "why.day_type.sunday_holiday": "domingos e feriados", // provisório
  "why.last.label": "Última", // provisório
  "why.last.detail": "{{weekday}}, {{date}} · {{delta}}", // provisório
  "why.last.other_trip": " · viagem das {{time}}", // provisório
  "why.delta.late": "{{n}} min depois da tabela", // provisório
  "why.delta.early": "{{n}} min antes da tabela", // provisório
  "why.delta.on_time": "na hora da tabela", // provisório
  "why.footnote": "O app usa a mediana das suas anotações, com mais peso para as recentes. Registros “para conferir” não entram.", // provisório
  "why.row.a11y": "{{label}}, {{value}}, {{detail}}", // provisório
  // E-08.5 Bloco 13: Cartões de guia do Início (D-196, D-202, ux/4.8 §5.3)
  "home.guide.line.title": "Agora, a linha que passa no seu ponto", // provisório
  "home.guide.line.body": "Cadastre o número, as paragens e os horários. A linha precisa de pelo menos 2 paragens: o seu ponto e outra por onde ela passa.", // provisório
  "home.guide.line.action": "Cadastrar a linha", // provisório
  "home.guide.register.title": "Pronto para anotar", // provisório
  "home.guide.register.body": "Quando pegar o ônibus, toque em Registrar. Cada embarque que você anota ajusta o horário do seu ponto.", // provisório
  "home.guide.register.action": "Ver os horários", // provisório
  "home.guide.mobilis.title": "Ache o seu ponto", // provisório
  "home.guide.mobilis.body": "Busque o ponto onde você pega o ônibus. Os horários começam como “estimado” e se ajustam a cada embarque que você anota.", // provisório
  "home.guide.mobilis.action": "Buscar meu ponto", // provisório
  // E-08.5 Bloco 14: Estados vazios (D-198, D-207, T-137)
  "search.empty.no_stops.title": "Você ainda não tem pontos", // provisório
  "search.empty.no_stops.body": "Cadastre o ponto onde você pega o ônibus para buscar por ele aqui.", // provisório
  "search.empty.prompt_pick": "Busque o ponto pelo nome, apelido ou número", // provisório
  "search.no_results.title": "Não achei “{{term}}”", // provisório
  "search.no_results.body": "Confira a escrita ou cadastre este ponto. Ele fica só no seu caderno.", // provisório
  "search.no_results.create": "Novo ponto “{{term}}”", // provisório
  "search.no_results.clear": "Limpar busca", // provisório
  "sheet_records.empty.headline": "Seu caderno está vazio", // provisório
  "sheet_records.empty.body": "Cada embarque que você anota aparece aqui, por dia. É com eles que o app aprende o horário real de cada ponto.", // provisório
  "sheet_records.empty.action_board": "Registrar embarque", // provisório
  "places.empty.headline": "Nenhum lugar salvo ainda", // provisório
  "places.empty.body": "Salve Casa, Facul ou outro lugar para ver com um toque qual ônibus pegar até lá.", // provisório
  "places.empty.action": "Adicionar lugar", // provisório
  "alarms.empty.title": "Nenhum aviso ligado", // provisório
  "alarms.empty.body": "O aviso diz a hora de sair para pegar o ônibus. Ele se liga numa opção de trajeto, em Ir para.", // provisório
  "alarms.empty.action_places": "Lugares e trajetos", // provisório
  "net.empty.lines_need_stops": "Nenhuma linha ainda. Uma linha precisa de pelo menos 2 pontos: cadastre os pontos primeiro.", // provisório
  // E-08.5 Bloco 15: Ajustes como índice e saudação (D-203, D-204, D-206, D-207)
  "settings.group.you": "Você", // provisório
  "settings.group.schedule": "Horários", // provisório
  "settings.group.alerts": "Avisos", // provisório
  "settings.group.network": "Rede e mapa", // provisório
  "settings.group.data": "Dados", // provisório
  "settings.name.title": "Meu nome", // provisório
  "settings.name.empty": "Opcional", // provisório
  "settings.name.label": "Como devo te chamar?", // provisório
  "settings.name.placeholder": "Seu nome ou apelido", // provisório
  "settings.name.hint": "Aparece só nas frases do Início. Fica neste aparelho e não entra no backup.", // provisório
  "settings.name.preview_title": "Como fica no Início", // provisório
  "settings.name.preview_question": "Para onde vamos hoje?", // provisório
  "settings.name.save": "Salvar", // provisório
  "settings.name.clear": "Apagar nome", // provisório
  "settings.places.row": "Lugares", // provisório
  "settings.places.none": "Nenhum lugar ainda", // provisório
  "settings.places.more": "e mais {{n}}", // provisório
  "settings.days.row": "Tipos de dia", // provisório
  "settings.days.value": "Hoje é {{type}} · {{exceptions}}", // provisório
  "settings.days.today.weekday": "dia útil", // provisório
  "settings.days.today.saturday": "sábado", // provisório
  "settings.days.today.sunday_holiday": "domingo ou feriado", // provisório
  "settings.days.exceptions.none": "sem exceções", // provisório
  "settings.days.exceptions.one": "1 exceção", // provisório
  "settings.days.exceptions.many": "{{n}} exceções", // provisório
  "settings.days.mobilis": "Horários da MOBILIS", // provisório
  "settings.days.exceptions": "Exceções", // provisório
  "settings.days.exceptions_hint": "Uma exceção troca o tipo de um dia, como uma véspera de Natal com horário de sábado.", // provisório
  "settings.holidays.row": "Feriados", // provisório
  "settings.holidays.yours": "Seus feriados", // provisório
  "settings.holidays.value_municipal": "Nacionais e de Leiria", // provisório
  "settings.holidays.value_national": "Só os nacionais", // provisório
  "settings.alarms.on_hint": "Tocam no horário que o app aprendeu", // provisório
  "settings.alarms.on_row": "Avisos ligados", // provisório
  "settings.map.ready_hint": "Leiria e arredores. O mapa abre mesmo sem internet; os horários já funcionam sem ela.", // provisório
  "settings.data.backup_row": "Backup", // provisório
  "settings.backup.hint": "Leva seus registros, lugares, avisos e ajustes. Guarde o arquivo onde quiser, como no iCloud Drive.", // provisório
  "settings.backup.import_hint": "Importar junta o arquivo com o que já está neste aparelho e atualiza o que for o mesmo registro. Dá para desfazer. O app mostra o resumo antes de confirmar.", // provisório
  // v1-e3-10 (ideia 249): importar rede nova pelo seletor de arquivo
  "settings.network_import": "Importar rede nova", // provisório
  "settings.network_import.hint": "Escolha o arquivo da rede da MOBILIS. O app junta com o que já está aqui e não apaga nada. Dá para desfazer.", // provisório
  "settings.network_import.summary": "Rede de {{from}}: {{lines}} linhas, {{stops}} pontos, {{trips}} viagens", // provisório
  "settings.network_import.already": "Esta rede já está neste aparelho. Nada será alterado.", // provisório
  "settings.network_import.invalid": "Este arquivo não é uma rede da MOBILIS do NoteBus.", // provisório
  "settings.network_import.confirm": "Importar", // provisório
  "settings.network_import.cancel": "Cancelar", // provisório
  "toast.network_import_done.title": "Rede nova importada", // provisório
  "toast.network_import_failed.title": "Não foi possível importar", // provisório
  "toast.network_import_failed.body": "Nada foi alterado.", // provisório
  "toast.network_import_undone.title": "Importação desfeita", // provisório
  "settings.back": "Ajustes", // provisório
  "settings.back.a11y": "Voltar para Ajustes", // provisório
  "greeting.morning": "Bom dia", // provisório
  "greeting.afternoon": "Boa tarde", // provisório
  "greeting.night": "Boa noite", // provisório
  "greeting.with_name": "{{greeting}}, {{name}}.", // provisório
  "greeting.plain": "{{greeting}}.", // provisório
  // E-08.5 Bloco 16: Registros por viagem (D-207)
  "sheet_records.section.now": "Agora", // provisório
  "sheet_records.now.badge": "Em viagem", // provisório
  "sheet_records.pending.check": "Conferir", // provisório
  "sheet_records.pending.unsure": "Não sei", // provisório
  "sheet_records.allchecked.headline": "Tudo conferido", // provisório
  "sheet_records.allchecked.body": "Nenhum registro pede sua atenção agora. Quando o app não souber qual viagem foi, ele avisa aqui.", // provisório
  "sheet_records.trip.route": "{{from}} → {{to}}", // provisório
  "sheet_records.trip.route_unknown": "{{from}} → ?", // provisório
  "sheet_records.trip.time_range": "{{start}} → {{end}}", // provisório
  "sheet_records.trip.time_line": "{{range}} · {{duration}}", // provisório
  "sheet_records.trip.duration": "{{n}} min", // provisório
  "sheet_records.trip.time_open": "embarcou {{time}}", // provisório
  "sheet_records.trip.delta": "embarque {{delta}}", // provisório
  "sheet_records.trip.no_alight": "a descida não foi registrada", // provisório
  "sheet_records.trip.a11y": "Linha {{line}}, {{route}}, {{time}}{{state}}", // provisório
  "sheet_records.line.passed": "Vi passar · {{stop}}", // provisório
  "sheet_records.line.alighted": "Desci · {{stop}}", // provisório
  "sheet_records.back": "Registros", // provisório
  "sheet_records.back.a11y": "Voltar para Registros", // provisório
  "sheet_records.page.subtitle": "{{day}} · {{duration}} de viagem", // provisório
  "sheet_records.page.boarding": "Embarque", // provisório
  "sheet_records.page.alighting": "Descida", // provisório
  "sheet_records.page.edit": "Editar", // provisório
  "sheet_records.page.table_line": "tabela {{time}} · {{delta}}", // provisório
  "sheet_records.page.table_line_plain": "tabela {{time}}", // provisório
  "sheet_records.page.alight_open": "Ainda em viagem", // provisório
  "sheet_records.page.alight_missing": "Descida não registrada", // provisório
  "sheet_records.page.learns": "Esta viagem ajuda o app a aprender o horário da linha {{line}} em {{stop}}.", // provisório
  "sheet_records.page.unmatched": "O app ainda não ligou esta viagem a um horário da tabela, então ela não ensina nada a ele.", // provisório
  "sheet_records.page.table_trip": "Viagem da tabela", // provisório
  "sheet_records.page.table_trip_value": "{{time}} de {{stop}}", // provisório
  "sheet_records.page.note": "Nota", // provisório
  "sheet_records.page.delete": "Apagar viagem", // provisório
  "sheet_records.page.delete_hint": "Apaga o embarque e a descida. Dá para desfazer logo depois.", // provisório
  "sheet_records.page.delete_hint_single": "Apaga o embarque. Dá para desfazer logo depois.", // provisório
  // E-08.5 Bloco 17: Início com frase viva (D-207, ideia 50)
  "home.greeting.eyebrow_with_name": "{{greeting}}, {{name}}", // provisório
  "home.greeting.eyebrow_plain": "{{greeting}}", // provisório
  "home.greeting.a11y": "{{eyebrow}}. {{headline}}", // provisório
  "home.greeting.arriving.minutes": "Seu ônibus chega em {{n}} minutos", // provisório
  "home.greeting.arriving.minutes_one": "Seu ônibus chega em 1 minuto", // provisório
  "home.greeting.arriving.leave": "Hora de sair para o ponto", // provisório
  "home.greeting.arriving.line": "→ {{place}} · esteja em {{stop}} às {{time}}", // provisório
  "home.greeting.arriving.line_no_place": "Esteja em {{stop}} às {{time}}", // provisório
  "home.greeting.invite.where": "Para onde vamos hoje?", // provisório
  "home.greeting.invite.line": "Qual linha você vai pegar?", // provisório
  "home.greeting.invite.faculty_or_home": "Vai para a Facul ou para casa?", // provisório
  "home.greeting.invite.first_bus": "Primeiro ônibus do dia?", // provisório
  "home.greeting.invite.going_home": "Voltando para casa?", // provisório
  "home.greeting.invite.note_next": "Anote o próximo ônibus que você pegar.", // provisório
  "settings.about.title": "Sobre", // provisório
  "settings.about.versions": "Versões", // provisório
  "settings.about.app_version": "Versão do app", // provisório
  "settings.about.schema_version": "Versão do banco de dados", // provisório
  "settings.about.data_version": "Horários da MOBILIS", // provisório
  "settings.about.data_none": "Nenhum horário instalado", // provisório
  "settings.about.credits": "Créditos", // provisório
  "settings.about.credit.holidays": "Feriados: date-holidays (CC BY-SA 3.0)", // provisório
  "settings.about.credit.map": "Mapa: OpenFreeMap © OpenMapTiles, dados de © OpenStreetMap contributors", // provisório
  "settings.about.licenses": "Licenças de código aberto", // provisório
  "settings.about.notice.not_mobilis": "O NoteBus não é um app da MOBILIS.", // provisório
  "settings.about.notice.times": "Os horários vêm de um arquivo importado e podem estar errados ou mudar.", // provisório
  "settings.about.notice.brand": "A logo e o ícone são provisórios e vão mudar.", // provisório
  "settings.about.build_unknown": "N/D", // provisório
  "terminal_detail.gap.a11y": "mostrar mais {{count}} paragens", // provisório
  // V1-E2 (contrato v1-e2-03-registros-tela, D-396, D-414)
  "records.filter.all": "Todas", // provisório
  "records.this_week": "Esta semana", // provisório
  "records.older_weeks": "Semanas anteriores", // provisório
  "records.pending.see_all": "Ver todas ({{n}})", // provisório
  "records.week.summary": "Semana de {{date}} · {{n}} viagens", // provisório
  "records.week.summary.a11y": "Semana de {{date}}, {{n}} viagens", // provisório
  "records.week.pending": "{{n}} para conferir", // provisório
  "records.no_alight.ask": "Onde você desceu?", // provisório
  "records.no_alight.body": "Toque na paragem onde você desceu. A hora fica a esperada para ela.", // provisório
  "records.no_alight.unknown": "Não dá para mostrar as paragens desta viagem.", // provisório
  "toast.alight_later.title": "Descida anotada", // provisório
  "toast.alight_later.body": "{{stop_name}} · ~{{time}}", // provisório
  "home.records_button.pending.a11y": "Registros, há registros para conferir", // provisório
  // V1-E2 (contrato v1-e2-04-tela-viagem, D-392, D-393)
  "trip.title.arrives": "Chega em ~{{minutes}} min", // provisório
  "trip.title.ongoing": "Em viagem", // provisório
  "trip.next_stop": "Próxima: {{stop_name}}", // provisório
  "trip.remaining.a11y": "faltam {{n}} paragens", // provisório
  "trip.choose_alight": "Escolher onde descer", // provisório
  "trip.change_alight": "Trocar a descida", // provisório
  "trip.choose.hint": "Toque na paragem onde vai descer", // provisório
  "trip.alight_here": "Desci aqui", // provisório
  "trip.search.placeholder": "Buscar paragem", // provisório
  "trip.done": "Viagem concluída · {{minutes}} min", // provisório
  "trip.done.late": "{{n}} min depois da tabela", // provisório
  "trip.done.early": "{{n}} min antes da tabela", // provisório
  "trip.boarded": "embarcou", // provisório
  "trip.table": "tabela {{time}}", // provisório
  "trip.usual": "costuma {{time}}", // provisório
  // V1-E2 (contrato v1-e2-04c-escolha-viagem-aberta, D-403, D-427)
  "board_over.title": "Você ainda está na viagem da {{line}}, desde {{time}}", // provisório
  "board_over.subtitle": "Embarque novo às {{time}}", // provisório
  "board_over.option.alighted": "Desci em…", // provisório
  "board_over.option.dismiss": "Dispensar a anterior", // provisório
  "board_over.option.review": "Deixar para conferir", // provisório
  "board_over.back_to_options": "Opções", // provisório
  "board_over.alight.title": "Onde você desceu?", // provisório
  "board_over.failed": "Não deu para gravar. Tente de novo.", // provisório
  "board_over.toast.alighted": "Descida em {{stop_name}} anotada", // provisório
  "board_over.notif.title": "Você ainda está numa viagem", // provisório
  "board_over.notif.body": "Toque para escolher o que fazer com a viagem da {{line}}", // provisório
  // V1-E2 (contrato v1-e2-06a-paragens-no-mapa, ideia 253, D-420)
  "stop.twin": "Do outro lado: {{direction}}", // provisório
  "stop.twin.a11y": "Abrir a paragem do outro lado, {{direction}}", // provisório
  // V1-E2 (contrato v1-e2-34-roteiro-no-aparelho, ideia 313, D-456)
  "settings.roteiro.row": "Roteiro desta build", // provisório
  "roteiro.build_header": "Build {{build}} · {{etapa}}", // provisório
  "roteiro.summary": "{{done}} de {{total}} feitos · {{failed}} falharam", // provisório
  "roteiro.state.a_fazer": "A fazer", // provisório
  "roteiro.state.passou": "Passou", // provisório
  "roteiro.state.falhou": "Falhou", // provisório
  "roteiro.state.nao_deu": "Não deu", // provisório
  "roteiro.label.onde": "Onde", // provisório
  "roteiro.label.fazer": "O que fazer", // provisório
  "roteiro.label.esperado": "O que deve acontecer", // provisório
  "roteiro.action.passou": "Passou", // provisório
  "roteiro.action.falhou": "Falhou", // provisório
  "roteiro.action.nao_deu": "Não deu para testar", // provisório
  "roteiro.action.exportar": "Exportar resultado", // provisório
  "roteiro.action.guardar": "Guardar", // provisório
  "roteiro.close": "Fechar", // provisório
  "roteiro.back": "Voltar", // provisório
  "roteiro.falhou.prompt": "O que aconteceu?", // provisório
  "roteiro.export.error": "Não consegui exportar o resultado. Os resultados continuam guardados.", // provisório
  "roteiro.row.a11y": "{{id}}, {{state}}. {{task}}", // provisório
  "roteiro.step.title": "Passo {{id}}", // provisório
  // v1-e4-07: Viagem automática (D-561, D-562)
  "settings.group.general": "Geral", // provisório
  "auto_trip.title": "Viagem automática", // provisório
  "auto_trip.intro": "Toque numa posição para trocar.", // provisório
  "auto_trip.current": "Atual", // provisório
  "auto_trip.off.name": "Desligada", // provisório
  "auto_trip.off.detail": "O app não acompanha a sua viagem: você registra tudo por toque.", // provisório
  "auto_trip.watching.name": "Observando", // provisório
  "auto_trip.watching.detail": "O app acompanha a sua localização com a tela apagada e dá palpites, sem gravar nada no caderno; gasta mais bateria.", // provisório
  "auto_trip.on.name": "Ligada", // provisório
  "auto_trip.on.detail": "O app registra a viagem sozinho no caderno; disponível depois de 30 palpites conferidos.", // provisório
  "auto_trip.row.a11y": "{{name}}. {{detail}}", // provisório
  "auto_trip.row.a11y_current": "{{name}}, posição atual. {{detail}}", // provisório
  "auto_trip.refused.location": "Para observar, o app precisa da localização em Sempre", // provisório
  "auto_trip.refused.location_path": "A viagem automática ficou desligada. Toque para abrir os Ajustes do iPhone e, em Localização, escolha Sempre.", // provisório
  "auto_trip.refused.motion": "Para observar, o app precisa contar os seus passos", // provisório
  "auto_trip.refused.motion_path": "A viagem automática ficou desligada. Toque para abrir os Ajustes do iPhone e permita o movimento.", // provisório
  "auto_trip.failed": "Não foi possível começar a observar", // provisório
  "auto_trip.failed_body": "A viagem automática ficou desligada. Nada foi alterado no caderno. Tente de novo.", // provisório
  // v1-e4-08: palpites e placar (D-563)
  "auto_trip.row.one_guess": "{{name}} · 1 palpite", // provisório
  "auto_trip.row.guesses": "{{name}} · {{n}} palpites", // provisório
  "auto_trip.guesses.title": "Palpites para conferir", // provisório
  "auto_trip.guesses.none": "Nenhum palpite para conferir.", // provisório
  "auto_trip.guesses.more": "Mais {{n}} para conferir depois destes.", // provisório
  "auto_trip.guess.board": "Palpite: você embarcou na {{line}}", // provisório
  "auto_trip.guess.board_which": "Palpite: você embarcou. {{lines}}?", // provisório
  "auto_trip.guess.alight": "Palpite: você desceu da {{line}}", // provisório
  "auto_trip.guess.alight_which": "Palpite: você desceu. {{lines}}?", // provisório
  "auto_trip.guess.or": " ou ", // provisório
  "auto_trip.guess.when": "{{day}}, às {{time}}, em {{stop}}", // provisório
  "auto_trip.guess.yes": "Foi isso", // provisório
  "auto_trip.guess.yes_line": "Foi na {{line}}", // provisório
  "auto_trip.guess.no": "Não foi", // provisório
  "auto_trip.guess.other_stop": "Desci em outra", // provisório
  "auto_trip.guess.which_stop": "Em que paragem você desceu?", // provisório
  "auto_trip.score.title": "Placar", // provisório
  "auto_trip.score.board": "Palpites de embarque conferidos: {{n}} de {{goal}}", // provisório
  "auto_trip.score.alight": "Palpites de descida conferidos: {{n}}", // provisório
  "auto_trip.score.detail": "Certos: {{right}}. Outra paragem ou hora: {{off}}. Errados: {{wrong}}.", // provisório
  "auto_trip.score.full": "O placar do embarque está completo, mas a posição Ligada ainda não funciona: o registro automático não foi construído.", // provisório
  "auto_trip.toast.wrong": "Palpite errado anotado", // provisório
  "auto_trip.toast.wrong_body": "Conta como erro no placar. Nada foi gravado no caderno.", // provisório
  "auto_trip.toast.checked": "Palpite conferido", // provisório
  "auto_trip.toast.already": "Já havia um registro seu perto dessa hora. Nada foi gravado de novo.", // provisório
  "auto_trip.toast.no_ride": "A descida não foi gravada: não achei no caderno uma viagem sem descida onde ela caiba.", // provisório
  "auto_trip.toast.undone": "Resposta desfeita", // provisório
  "auto_trip.toast.undone_body": "O palpite voltou para conferir.", // provisório
  // v1-e4-10: Jornada (D-564 a D-577)
  "journey.title.planned": "Planejada",
  "journey.title.walking": "A caminho", // provisório
  "journey.title.at_stop": "No ponto",
  "journey.title.at_stop_since": "No ponto desde {{time}}",
  "journey.title.riding": "A bordo",
  "journey.title.to_place": "A pé até {{place}}",
  "journey.title.done": "Concluída", // provisório
  "journey.phrase.leave_at": "Saia às {{time}} para pegar a {{line}} das {{bus}}.",
  "journey.phrase.leave_now": "Saia agora para pegar a {{line}} das {{bus}}.", // provisório
  "journey.phrase.walking": "Você deve chegar ao ponto às {{time}}.",
  "journey.phrase.passes": "Seu ônibus deve passar em {{n}} minutos.",
  "journey.phrase.passes_one": "Seu ônibus deve passar em 1 minuto.", // provisório
  "journey.phrase.passes_now": "Seu ônibus deve passar agora.", // provisório
  "journey.phrase.late": "Seu ônibus está {{n}} minutos atrasado.",
  "journey.phrase.late_one": "Seu ônibus está 1 minuto atrasado.", // provisório
  "journey.phrase.overdue": "Seu ônibus já deveria ter passado.",
  "journey.phrase.arrives": "Você chega em {{n}} minutos.",
  "journey.phrase.arrives_one": "Você chega em 1 minuto.", // provisório
  "journey.phrase.arrives_now": "Você está chegando.", // provisório
  "journey.phrase.next_is_yours": "A próxima deve ser a sua.",
  "journey.phrase.arrive_place": "Você deve chegar às {{time}}.",
  "journey.phrase.walk_to": "A pé até {{place}}.", // provisório
  "journey.phrase.arrived": "Chegou às {{time}}.",
  "journey.phrase.arrived_around": "Chegou por volta das {{time}}.", // provisório
  "journey.big.until": "até {{time}}",
  "journey.line.at_stop": "no ponto {{stop_name}}", // provisório
  "journey.line.at_stop_walk": "no ponto {{stop_name}} · {{n}} min a pé",
  "journey.line.bus": "{{line}} das {{time}}",
  "journey.line.remaining": "faltam {{n}} paragens", // provisório
  "journey.line.remaining_one": "falta 1 paragem", // provisório
  "journey.line.remaining_late": "{{remaining}} · {{n}} min de atraso", // provisório
  "journey.line.remaining_early": "{{remaining}} · {{n}} min adiantado", // provisório
  "journey.line.alighted": "desceu em {{stop_name}} às {{time}}",
  "journey.action.go": "Vou neste",
  "journey.action.go.a11y": "Vou neste: linha {{line}} das {{time}}", // provisório
  "journey.action.leave": "Saí agora",
  "journey.action.change": "Trocar",
  "journey.action.change.a11y": "Trocar de ônibus", // provisório
  "journey.action.cancel.a11y": "Cancelar este ônibus", // provisório
  "journey.action.reach": "Cheguei ao ponto",
  "journey.action.board": "Registrar embarque",
  "journey.action.miss": "Perdi",
  "journey.action.miss.a11y": "Perdi o ônibus", // provisório
  "journey.action.alight_choice": "Descer em {{stop_name}} ›",
  "journey.action.alight_choice.a11y": "Descer em {{stop_name}}. Trocar a descida", // provisório
  "journey.action.arrived": "Cheguei",
  "journey.action.directions": "Como chegar",
  "journey.action.directions.a11y": "Como chegar. Abre o Mapas com o caminho a pé", // provisório
  "journey.card.hint": "Abre a tela da viagem", // provisório
  "journey.done.hint": "Abre a viagem em Registros", // provisório
  "journey.ruler.you": "você",
  "journey.ruler.slack": "{{n}} min de folga",
  "journey.ruler.may_have_passed": "ele pode já ter passado",
  "journey.ruler.passed": "ele já deve ter passado",
  "journey.ruler.passing": "costuma passar agora",
  "journey.ruler.table_now": "deve passar agora", // provisório
  "journey.ruler.usual": "costuma passar",
  "journey.ruler.late": "se atrasar",
  "journey.ruler.table": "pela tabela",
  "journey.ruler.hours": "não antes de {{early}} · costuma {{usual}} · até {{until}}",
  "journey.ruler.a11y.range": "Linha {{line}}. Costuma passar entre {{early}} e {{usual}}; se atrasar, até {{until}}.", // provisório
  "journey.ruler.a11y.at": "Linha {{line}}. Costuma passar às {{usual}}; se atrasar, até {{until}}.", // provisório
  "journey.ruler.a11y.table": "Linha {{line}}. Pela tabela, entre {{early}} e {{until}}.", // provisório
  "journey.ruler.a11y.you": "Você chega ao ponto às {{time}}.", // provisório
  "journey.ruler.a11y.you_at_stop": "Você está no ponto.", // provisório
  "journey.stops.more": "mais {{n}} paragens",
  "journey.stops.more_one": "mais 1 paragem", // provisório
  "journey.stops.a11y.board": "Embarque: {{stop_name}}, {{time}}", // provisório
  "journey.stops.a11y.next": "Próxima: {{stop_name}}, {{time}}", // provisório
  "journey.stops.a11y.alight": "Descida: {{stop_name}}, {{time}}", // provisório
  "journey.stops.a11y.more": "{{more}}. Ver todas as paragens", // provisório
  "journey.drawer.title": "Descer em",
  "journey.drawer.current": "a sua descida agora",
  "journey.drawer.unknown": "Ainda não sei",
  "journey.pill.leave_in": "Sair às {{time}} · em {{n}} min",
  "journey.pill.leave_now": "Sair agora", // provisório
  "journey.pill.walking": "no ponto às {{time}}",
  "journey.pill.passes": "passa em ~{{n}} min",
  "journey.pill.passes_now": "passa agora", // provisório
  "journey.pill.late": "atrasado {{n}} min · até {{time}}",
  "journey.pill.overdue": "já deveria ter passado", // provisório
  "journey.pill.next_is_yours": "a próxima deve ser a sua",
  "journey.pill.place": "{{place}} às {{time}}",
  "journey.pill.place_no_time": "A pé até {{place}}", // provisório
  "journey.pill.a11y": "Jornada. {{text}}", // provisório
  "journey.summary.total": "{{n}} min porta a porta",
  "journey.summary.total_around": "cerca de {{n}} min porta a porta",
  "journey.summary.walk": "{{n}} min a pé", // provisório
  "journey.summary.wait": "{{n}} min esperando", // provisório
  "journey.summary.bus": "{{n}} min no ônibus", // provisório
  "journey.summary.around": "cerca de {{text}}",
  "journey.summary.on_time": "na hora da tabela", // provisório
} as const;


export type MessageKey = keyof typeof ptBR;
