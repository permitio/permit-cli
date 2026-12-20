{{#each roles}}
resource "permitio_role" "{{label}}" {
  key         = {{quote key}}
  name        = {{quote name}}
{{#if resource}}
  resource    = permitio_resource.{{resource}}.key
{{/if}}
{{#if definition.permissions.length}}
  permissions = {{strings definition.permissions}}
{{/if}}
{{#if definition.description}}
  description = {{quote definition.description}}
{{/if}}
{{#if definition.extends.length}}
  extends = {{strings definition.extends}}
{{/if}}
{{#if definition.attributes}}
  attributes = {{jsonencode definition.attributes}}
{{/if}}
{{#if dependencies.length}}
  depends_on  = [{{#each dependencies}}{{this}}{{#unless @last}}, {{/unless}}{{/each}}]
{{/if}}
}
{{/each}}
