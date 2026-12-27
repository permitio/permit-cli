// Save this as example.cpp next to CMakeLists.txt, and run:
//   cmake -S . -B build
//   cmake --build build
//   ./build/example

#include <exception>
#include <iostream>

#include <permit/permit.h>

// Ends with 0 if the user is permitted, 1 if not, and 2 without a decision.
int main() {
  try {
    // The client reads the API key from PERMIT_API_KEY.
    permit::ClientOptions options;
    options.pdp_url = "http://localhost:7766";
    const permit::Client client(options);

    if (client.check("{{USER_ID}}", "{{ACTIONS}}", "{{RESOURCES}}")) {
      std::cout << "{{USER_NAME}} is PERMITTED to {{ACTIONS}} {{RESOURCES}}!" << '\n';
      return 0;
    }
    std::cout << "{{USER_NAME}} is NOT PERMITTED to {{ACTIONS}} {{RESOURCES}}!" << '\n';
    return 1;
  } catch (const std::exception& error) {
    std::cerr << "The permission check failed. " << error.what() << '\n';
    return 2;
  }
}
