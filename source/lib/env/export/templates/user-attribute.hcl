{{#each attributes}}
resource "permitio_user_attribute" "{{label}}" {
  key         = {{quote key}}
  type        = {{quote type}}
  description = {{quote description}}
}
{{/each}}
