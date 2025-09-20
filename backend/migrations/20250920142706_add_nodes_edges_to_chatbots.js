/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function(knex) {
  // Usamos .alterTable() para modificar uma tabela que já existe
  return knex.schema.alterTable('chatbots', function(table) {
    // Adiciona uma coluna chamada 'nodes' do tipo JSON.
    // O valor padrão será um array vazio '[]'.
    table.jsonb('nodes').defaultTo('[]');
    
    // Adiciona uma coluna chamada 'edges' do tipo JSON.
    // O valor padrão também será um array vazio '[]'.
    table.jsonb('edges').defaultTo('[]');
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function(knex) {
  // A função 'down' faz o oposto, ela remove as colunas caso a gente precise desfazer.
  return knex.schema.alterTable('chatbots', function(table) {
    table.dropColumn('nodes');
    table.dropColumn('edges');
  });
};