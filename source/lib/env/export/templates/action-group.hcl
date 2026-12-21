{{#each groups}}
resource "permitio_resource_action_group" "{{label}}" {
  resource = permitio_resource.{{resource}}.key
  key      = {{quote group.key}}
  name     = {{quote group.name}}
  actions  = [{{#each group.actions}}{{quote this}}{{#unless @last}}, {{/unless}}{{/each}}]
{{#if group.description}}
  description = {{quote group.description}}
{{/if}}
{{#if group.attributes}}
  attributes  = {{jsonencode group.attributes}}
{{/if}}
}
{{/each}}
