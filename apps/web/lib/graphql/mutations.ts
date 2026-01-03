import { gql } from '@apollo/client';

export const SIGNUP_MUTATION = gql`
  mutation Signup($dto: AuthDto!) {
    signup(dto: $dto) {
      access_token
      refresh_token
    }
  }
`;

export const SIGNIN_MUTATION = gql`
  mutation Signin($dto: AuthDto!) {
    signin(dto: $dto) {
      access_token
      refresh_token
    }
  }
`;
