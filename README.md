# CaprichaCris (C&C)

Controle local de limpezas e finanças. Instala como PWA e funciona offline para os dados e relatórios locais; compartilhar cobranças por WhatsApp requer internet.

## Arquivos

- index.html: interface principal e histórico legado.
- app.js: abas de serviços, pagamentos, financeiro, despesas, cobranças, relatórios e configurações.
- finance-core.js: migração, valores em centavos, status, cálculos, recorrências e validação do backup.
- manifest.webmanifest, icon.svg, icon-192.png, icon-512.png, icon-maskable-192.png, icon-maskable-512.png, brand-theme.css e sw.js: PWA, identidade visual e cache offline.
- tests/finance-core.test.mjs: testes automatizados do núcleo.

## Dados e migração

Os dados antigos continuam na chave localStorage cris-limpezas-v1. Na primeira inicialização do esquema 3, o app guarda uma cópia do armazenamento anterior antes de migrar; serviços antigos sem pagamento recebem o status Não informado. Os valores históricos existentes são mantidos em centavos e tarifas atuais só são usadas para serviços novos ou registros legados sem preço. Apartamentos só são memorizados após confirmação, separados pelo nome do proprietário para evitar confusão entre unidades com a mesma numeração.

Os dados continuam no navegador/aparelho e não sincronizam entre dispositivos. Baixe um backup JSON antes de trocar de celular. Restaurar exige confirmação.

## Testes

Com Node.js instalado, execute node --test dentro da pasta do projeto. O app não depende de serviços pagos ou bibliotecas externas de gráficos.

## Publicação

Envie os arquivos da pasta para a raiz do branch publicado pelo GitHub Pages. O service worker usa cache versionado e inclui os dois módulos JavaScript; atualizar o cache baixa os módulos novos sem apagar localStorage.
