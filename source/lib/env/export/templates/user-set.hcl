{{#each sets}}
resource "permitio_user_set" "{{label}}" {
  key = {{quote key}}
  name = {{quote name}}
  conditions = {{jsonencode conditions}}
{{#if description}}
  description = {{quote description}}
{{/if}}
{{#if parent}}
  parent_id = permitio_user_set.{{parent}}.id
{{/if}}
{{#if dependencies.length}}
  depends_on = [
    {{#each dependencies}}
    {{this}}{{#unless @last}},{{/unless}}
    {{/each}}
  ]
{{/if}}
}
{{/each}}
