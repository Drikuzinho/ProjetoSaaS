/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function(knex) {
  // Este código é executado quando rodamos a migração
  return knex.schema.createTable('chatbots', function(table) {
    table.increments('id').primary(); // ID único do chatbot (Ex: 1, 2, 3...)
    table.string('name', 255).notNullable(); // Nome do chatbot (Ex: "Chatbot de Vendas")

    // Esta é a coluna que conecta o chatbot a um usuário
    table.integer('user_id').unsigned().notNullable();
    
    // Aqui criamos a relação: a coluna 'user_id' desta tabela se refere à coluna 'id' da tabela 'users'
    table.foreign('user_id').references('id').inTable('users');

    table.timestamps(true, true); // Adiciona as colunas 'created_at' e 'updated_at'
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function(knex) {
  // Este código é executado se precisarmos desfazer a migração
  return knex.schema.dropTable('chatbots');
};