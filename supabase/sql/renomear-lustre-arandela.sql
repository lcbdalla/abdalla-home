-- 01/01/2027: duas teclas mudaram de nome no Home Assistant. Troca só o identificador;
-- nome, cômodo, ordem e tamanho dos cartões ficam como estão. Pode rodar mais de uma vez.
update public.controle_equipamentos set entity_id = 'switch.hall_entrada_lustre_tecla' where entity_id = 'switch.int_living_escada_l2';
update public.controle_equipamentos set entity_id = 'switch.garagem_arandela_tecla'    where entity_id = 'switch.int_living_entrada_l4';

-- Conferência: têm de aparecer 2 linhas (Lustre e Arandela).
select nome, entity_id from public.controle_equipamentos
where entity_id in ('switch.hall_entrada_lustre_tecla', 'switch.garagem_arandela_tecla');
