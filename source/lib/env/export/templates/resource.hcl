{{#each resources}}
resource "permitio_resource" "{{label}}" {
  name        = {{quote name}}
  description = {{quote description}}
  key         = {{quote key}}
{{#if urn}}
  urn         = {{quote urn}}
{{/if}}

  actions = {
    {{#each actions}}
    {{quote @key}} = {
      name = {{quote name}}
      {{#if description}}
      description = {{quote description}}
      {{/if}}
      {{#if attributes}}
      attributes = {{jsonencode attributes}}
      {{/if}}
    }
    {{/each}}
  }
  attributes = {
    {{#each attributes}}
    {{quote @key}} = {
      type = {{quote type}}
      {{#if description}}
      description = {{quote description}}
      {{/if}}
    }
    {{/each}}
  }
}
{{/each}}
