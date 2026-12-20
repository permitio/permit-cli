{{#each rules}}
resource "permitio_condition_set_rule" "{{label}}" {
  user_set     = {{user}}.key
{{#if isRole}}
  is_role      = true
{{/if}}
  permission   = {{quote permission}}
  resource_set = {{resource}}.key
{{#if isResource}}
  is_resource  = true
{{/if}}
}
{{/each}}
